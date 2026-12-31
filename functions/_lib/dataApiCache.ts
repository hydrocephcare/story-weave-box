/**
 * Edge cache in front of Neon's Data API for public catalogue reads.
 *
 * The Data API is a separate service from the database and sometimes answers 502/503/504
 * even when the database is healthy. Public lists (units, published sets, settings the
 * site config exposes) are identical for everyone, so Cloudflare keeps one copy for a
 * short time and, when the Data API is failing, serves the last good copy instead.
 */
import { readPlan } from "../../src/lib/edge-cache-rules.ts";

const UPSTREAM = "https://ep-dry-haze-benks3ew.apirest.c-9.us-east-2.aws.neon.tech/neondb/rest/v1";
const KEEP_SECONDS = 7 * 24 * 60 * 60;
const GUEST_TOKEN = "https://ep-dry-haze-benks3ew.neonauth.c-9.us-east-2.aws.neon.tech/neondb/auth/token/anonymous";

// Guests ask without a token, so a page need not wait for one. The same read-only guest token any browser can get is fetched here once and reused until it is about to run out.
let guest: { token: string; until: number } | null = null;
async function guestAuthorization(): Promise<string> {
  if (guest && Date.now() < guest.until) return guest.token;
  const answer = await fetch(GUEST_TOKEN, { headers: { origin: "https://www.ompathstudy.com" }, signal: AbortSignal.timeout(8000) });
  const token = String(((await answer.json()) as { token?: string })?.token || "");
  if (!token) throw new Error("No guest token.");
  let until = Date.now() + 60_000;
  try { until = Number(JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp) * 1000 - 60_000 || until; } catch { /* a token we cannot read is kept for a minute */ }
  guest = { token: `Bearer ${token}`, until };
  return guest.token;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/**
 * The health and courses sites have no sign-in, and the Data API answers browsers on the main address only. Their pages ask here instead,
 * always as a guest: a token sent along is ignored, so nothing private can be read this way.
 */
export async function handleGuestData(request: Request): Promise<Response> {
  const url = new URL(request.url), table = url.pathname.replace(/^\/api\/guest-data\//, ""), call = /^rpc\/[a-z0-9_]+$/.test(table);
  const reads = request.method === "GET" || request.method === "HEAD";
  if (!call && !/^[a-z0-9_]+$/.test(table)) return json(404, { message: "Unknown list." });
  if (!reads && !(call && request.method === "POST")) return json(405, { message: "Reads only." });
  try {
    const headers = new Headers({ authorization: await guestAuthorization() });
    for (const name of ["accept", "content-type", "accept-profile", "content-profile", "range", "range-unit", "prefer"]) { const value = request.headers.get(name); if (value) headers.set(name, value); }
    const answer = await fetch(`${UPSTREAM}/${table}${url.search}`, { method: request.method, headers, body: reads ? undefined : await request.text(), signal: AbortSignal.timeout(9000) });
    const out = new Headers({ "Cache-Control": "no-store", "Content-Type": answer.headers.get("content-type") || "application/json" }), range = answer.headers.get("content-range");
    if (range) out.set("content-range", range);
    return new Response(answer.body, { status: answer.status, headers: out });
  } catch { return json(503, { message: "Data API unavailable." }); }
}

export async function handleDataApiCache(request: Request, waitUntil?: (work: Promise<unknown>) => void): Promise<Response> {
  if (request.method !== "GET") return json(405, { message: "Reads only." });
  const url = new URL(request.url);
  const table = url.pathname.replace(/^\/api\/data-cache\/?/, "");
  const authorization = request.headers.get("authorization") || "";
  const plan = table ? readPlan(table, url.searchParams, authorization) : null;
  if (!plan) return json(403, { message: "This read is not cached." });
  // A signed-in copy is filed under a hash of the whole token, so nobody else can ever read it.
  let scope = "shared";
  if (plan.scope === "token") {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(authorization));
    scope = "t" + Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(`https://data-cache.ompathstudy.invalid/${scope}/${table}${url.search}`);
  const saved = await cache.match(cacheKey);
  const ageSeconds = saved ? (Date.now() - Number(saved.headers.get("x-cached-at") || 0)) / 1000 : Infinity;
  const serve = (response: Response, state: string) => {
    const out = new Response(response.body, response);
    out.headers.set("x-data-cache", state);
    out.headers.set("Cache-Control", "no-store");
    return out;
  };
  if (saved && ageSeconds < plan.freshSeconds) return serve(saved, "hit");

  const read = async (): Promise<Response> => {
    const headers = new Headers({ Accept: "application/json" });
    for (const name of ["authorization", "apikey", "accept-profile", "range", "prefer"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (!authorization) headers.set("authorization", await guestAuthorization());
    const upstream = await fetch(`${UPSTREAM}/${table}${url.search}`, { headers, signal: AbortSignal.timeout(9000) });
    if (upstream.ok) {
      const body = await upstream.text();
      const stored = new Response(body, { status: 200, headers: { "Content-Type": upstream.headers.get("content-type") || "application/json", "Cache-Control": `public, max-age=${KEEP_SECONDS}`, "x-cached-at": String(Date.now()), ...(upstream.headers.get("content-range") ? { "Content-Range": upstream.headers.get("content-range") as string } : {}) } });
      await cache.put(cacheKey, stored.clone());
      return serve(stored, "miss");
    }
    // Keep serving the last copy only for server trouble, never after a refusal such as 401.
    if (saved && upstream.status >= 500) return serve(saved, "stale");
    return new Response(upstream.body, { status: upstream.status, headers: { "Content-Type": upstream.headers.get("content-type") || "application/json", "Cache-Control": "no-store", "x-data-cache": "error" } });
  };

  // a public list that is a little old is sent at once and renewed behind the reader; a signed-in copy is always read again
  if (saved && waitUntil && plan.scope === "shared" && ageSeconds < (table === "stories" ? 600 : 24 * 3600)) {
    waitUntil(read().catch(() => undefined));
    return serve(saved.clone(), "stale");
  }
  try {
    return await read();
  } catch {
    if (saved) return serve(saved, "stale");
    return json(503, { message: "Data API unavailable." });
  }
}
