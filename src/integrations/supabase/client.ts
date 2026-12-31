/**
 * Compatibility export retained while application imports are migrated.
 * This is not a Supabase database client: `.from()` queries and authentication run through Neon.
 * `.functions.invoke()` is reserved for stateless Supabase Edge Function processing.
 * Never persist article bodies, drafts or article versions in Supabase DB or Storage.
 */
import { createClient, SupabaseAuthAdapter } from "@neondatabase/neon-js";
import type { Database } from "./types";
import { NEON_AUTH_URL, NEON_DATA_API_URL } from "@/lib/neon-config";
import { openSite } from "@/lib/here";
import { readPlan } from "@/lib/edge-cache-rules";
import { isGuest } from "@/lib/signedInFlag";
import { fallbackKey, freshRead, recallRead, rememberRead } from "@/lib/read-fallback";

// Cloudflare Pages evaluates server bundles in a restricted global scope.
// Creating the Neon Auth adapter at module load time can trigger async crypto
// work before a request exists, which Cloudflare rejects. Defer client creation
// until the first real application access instead.
type NeonClient = ReturnType<typeof createClient<Database>>;
// Neon Data API GETs occasionally return transient 502/503/504 responses. When an
// endpoint-wide outage happens, every mounted component used to hammer the same
// tables in parallel and the tab filled with dozens of doomed 504s. Reads are now
// deduplicated while in flight, retried with a short backoff, and short-circuited
// for a cool-down once the outage is confirmed, so a page can finish rendering
// from its static payloads and caches instead of queueing dead requests.
// Writes and RPC POSTs are never retried or short-circuited: the server may have
// committed them before a gateway timeout was returned, and a user action must
// always reach the API.
const TRANSIENT_STATUSES = [502, 503, 504];
const inflightReads = new Map<string, Promise<Response>>();
let transientFailures = 0;
let cooldownUntil = 0;
let cooldownMs = 15_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const headerOf = (input: RequestInfo | URL, init: RequestInit | undefined, name: string): string => {
  const fromInit = init?.headers as Headers | Record<string, string> | undefined;
  if (fromInit && typeof (fromInit as Headers).get === "function") return String((fromInit as Headers).get(name) || "");
  if (fromInit && typeof fromInit === "object") {
    const entry = Object.entries(fromInit).find(([key]) => key.toLowerCase() === name.toLowerCase());
    return String(entry?.[1] ?? "");
  }
  if (typeof Request !== "undefined" && input instanceof Request) return String(input.headers.get(name) || "");
  return "";
};

// The exact same shape a real gateway failure produces, so every caller's normal
// error path handles a cool-down response without special-casing.
const coolingDownResponse = () =>
  new Response(JSON.stringify({ message: "This part of the site is busy. Please try again in a moment." }), {
    status: 503,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const retryTransientRead: typeof fetch = async (input, init) => {
  const requestMethod = typeof Request !== "undefined" && input instanceof Request ? input.method : "GET";
  const method = String(init?.method || requestMethod).toUpperCase();
  if (method !== "GET") return fetch(input, init);

  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const saveKey = fallbackKey(url, headerOf(input, init, "authorization"));
  const lastGood = () => (saveKey ? recallRead(saveKey) : null);

  const fresh = saveKey ? freshRead(saveKey) : null;
  if (fresh) return fresh;

  // While the data API is confirmed sick, fail fast instead of adding more load.
  const offline = typeof navigator !== "undefined" && navigator.onLine === false; // the service worker may still hold the answer
  if (!offline && Date.now() < cooldownUntil) return lastGood() ?? coolingDownResponse();

  const key = `${url}|${headerOf(input, init, "authorization")}|${headerOf(input, init, "apikey")}`;
  const inflight = inflightReads.get(key);
  if (inflight) return (await inflight).clone();

  // Public catalogue reads go through Cloudflare's shared copy, which also covers a failing Data API.
  const shareable = (() => {
    try {
      if (!url.startsWith(NEON_DATA_API_URL + "/")) return false;
      const parsed = new URL(url);
      const table = parsed.pathname.split("/rest/v1/")[1] || "";
      return readPlan(table, parsed.searchParams, headerOf(input, init, "authorization")) !== null;
    } catch { return false; }
  })();
  const viaEdge = shareable && typeof location !== "undefined" && url.startsWith(NEON_DATA_API_URL + "/") && /^https?:/.test(location.origin);
  const edgeUrl = viaEdge ? url.replace(NEON_DATA_API_URL + "/", `${location.origin}/api/data-cache/`) : "";
  const send = (): Promise<Response> => {
    if (!viaEdge) return fetch(input, init);
    return fetch(typeof input === "string" || input instanceof URL ? edgeUrl : new Request(edgeUrl, input), init);
  };

  const request = (async (): Promise<Response> => {
    let response: Response | null = null;
    for (let attempt = offline ? 2 : 0; attempt < 3; attempt++) {
      try {
        response = await send();
      } catch (error) {
        transientFailures += 1;
        if (attempt === 2) {
          const saved = lastGood();
          if (saved) return saved;
          throw error;
        }
        await sleep(400 * (attempt + 1));
        continue;
      }
      if (!TRANSIENT_STATUSES.includes(response.status)) {
        transientFailures = 0;
        cooldownMs = 15_000;
        if (saveKey && response.ok) await rememberRead(saveKey, response);
        return response;
      }
      transientFailures += 1;
      if (attempt === 2) break;
      await sleep(400 * (attempt + 1));
    }
    if (offline) transientFailures = 0;
    if (transientFailures >= 3) {
      cooldownUntil = Date.now() + cooldownMs;
      cooldownMs = Math.min(cooldownMs * 2, 120_000);
    }
    return lastGood() ?? response ?? coolingDownResponse();
  })();

  inflightReads.set(key, request);
  try {
    // Every caller gets its own copy of the body; the shared response stays unread.
    return (await request).clone();
  } finally {
    if (inflightReads.get(key) === request) inflightReads.delete(key);
  }
};
/** Public lists are the same for every guest, so they are asked for at once instead of after the sign-in check. */
const guestFirst = (withToken: typeof fetch): typeof fetch => async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const method = String(init?.method || (typeof Request !== "undefined" && input instanceof Request ? input.method : "GET")).toUpperCase();
  if (method === "GET" && typeof location !== "undefined" && /^https?:/.test(location.origin) && url.startsWith(NEON_DATA_API_URL + "/") && (openSite || isGuest() || navigator.onLine === false)) {
    const parsed = new URL(url);
    if (readPlan(parsed.pathname.split("/rest/v1/")[1] || "", parsed.searchParams, "")?.scope === "shared") {
      const response = await retryTransientRead(input, init);
      if (response.status !== 401 && response.status !== 403) return response;
    }
  }
  // the health and courses sites have no sign-in; their own server asks for them, as a guest
  if (openSite && url.startsWith(NEON_DATA_API_URL + "/")) {
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.delete("authorization");
    const body = method === "GET" || method === "HEAD" ? undefined : init?.body ?? (input instanceof Request ? await input.text() : undefined);
    return fetch(url.replace(NEON_DATA_API_URL + "/", `${location.origin}/api/guest-data/`), { method, headers, body, signal: init?.signal });
  }
  return withToken(input, init);
};
let neonClient: NeonClient | undefined;
const getNeonClient = (): NeonClient => {
  if (!neonClient) {
    neonClient = createClient<Database>({
      auth: { adapter: SupabaseAuthAdapter(), url: NEON_AUTH_URL, allowAnonymous: true },
      dataApi: { url: NEON_DATA_API_URL, options: { global: { fetch: retryTransientRead } } },
    });
    const rest = neonClient as unknown as { fetch?: typeof fetch };
    if (rest.fetch) rest.fetch = guestFirst(rest.fetch);
  }
  return neonClient;
};

type SupabaseCompat = NeonClient & {
  functions: {
    invoke: <T = any>(name: string, options?: { body?: unknown; headers?: Record<string, string> }) => Promise<{ data: T | null; error: Error | null }>;
  };
};

export const supabase = new Proxy({} as SupabaseCompat, {
  get(target, property, receiver) {
    // Keep compatibility helpers attached to the proxy target.
    if (Reflect.has(target, property)) return Reflect.get(target, property, receiver);
    const client = getNeonClient();
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

Object.assign(supabase, {
  functions: {
    invoke: async <T = any>(name: string, options?: { body?: unknown; headers?: Record<string, string> }) => {
      const client = getNeonClient();
      const { data: { session } } = await client.auth.getSession();
      const authAdapter = client.auth as typeof client.auth & { getJWTToken?: () => Promise<string | null> };
      const neonToken = await authAdapter.getJWTToken?.() || session?.access_token || null;
      const directRoutes: Record<string, string> = {
        "contest-control": "/api/contest-control",
        "google-drive-oauth": "/api/google-drive-oauth",
        "google-drive-import": "/api/google-drive-import",
      };
      const endpoint = directRoutes[name] || `/api/neon-functions?name=${encodeURIComponent(name)}`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(neonToken ? { Authorization: `Bearer ${neonToken}` } : {}),
          ...(options?.headers || {}),
        },
        body: JSON.stringify(options?.body ?? {}),
      });
      const data = await response.json().catch(() => null) as T | null;
      return {
        data: response.ok ? data : null,
        error: response.ok ? null : new Error((data as { error?: string } | null)?.error || `Function ${name} failed (${response.status})`),
      };
    },
  },
});
