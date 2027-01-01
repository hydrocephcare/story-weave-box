import { neon } from "@neondatabase/serverless";

// Public catalogue reads straight from the database. Neon's separate Data API service often answers 504 even when the
// database is healthy, which left the homepage showing zero notes and the papers library empty. Only published,
// non-deleted rows of a short list of tables are readable here, and the last good answer is kept at the edge.

const TABLES = new Set(["articles", "mcq_sets", "flashcard_sets", "essays", "full_papers"]);
const RPCS = { category_counts: "SELECT * FROM public.category_counts()", exam_catalog: "SELECT * FROM public.exam_catalog()", exam_kinds: "SELECT id, kind FROM public.exam_catalog()" };
const BLOCKED = new Set(["user_id", "created_by", "email", "token", "secret"]);
const FRESH = 300;

const json = (body, status = 200, state = "none") => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "x-site-data": state },
});

export async function onRequestGet({ request, waitUntil }) {
  const url = new URL(request.url);
  const rpc = url.searchParams.get("rpc");
  const table = url.searchParams.get("table");
  const topic = url.searchParams.get("topic");
  let text, label;
  if (topic) {
    // asked with nobody signed in, so the database itself leaves out what guests may not see (members-only deep notes)
    if (topic.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(topic)) return json({ error: "Bad topic." }, 400);
    text = `SELECT p->'content' AS content, p->'reviewed' AS reviewed FROM public.get_topic_page('${topic}') AS p WHERE p IS NOT NULL`;
    label = `topic|${topic}`;
  } else if (rpc) {
    if (!RPCS[rpc]) return json({ error: "Unknown read." }, 400);
    text = RPCS[rpc]; label = rpc;
  } else {
    if (!TABLES.has(table || "")) return json({ error: "Unknown table." }, 400);
    const cols = String(url.searchParams.get("columns") || "id").split(",").map((c) => c.trim());
    if (!cols.length || cols.length > 40 || cols.some((c) => !/^[a-z_][a-z0-9_]*$/.test(c) || BLOCKED.has(c))) return json({ error: "Bad columns." }, 400);
    const order = /^[a-z_][a-z0-9_]*$/.test(url.searchParams.get("order") || "") ? url.searchParams.get("order") : "created_at";
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 1800, 1), 3000);
    const only = String(url.searchParams.get("id") || "");
    if (only && !/^[0-9a-f-]{36}$/i.test(only)) return json({ error: "Bad id." }, 400);
    const source = String(url.searchParams.get("source") || "");
    if (source && !/^[a-z_]{3,30}$/.test(source)) return json({ error: "Bad source." }, 400);
    // "<column>__len" returns just the number of items in a JSON list, so a page that only counts questions does not download them all
    const quoted = cols.map((c) => c.endsWith("__len") ? `CASE WHEN jsonb_typeof(to_jsonb("${c.slice(0, -5)}")) = 'array' THEN jsonb_array_length(to_jsonb("${c.slice(0, -5)}")) ELSE 0 END AS "${c}"` : `"${c}"`).join(", ");
    text = `SELECT ${quoted} FROM public."${table}" WHERE published AND deleted_at IS NULL${only ? ` AND id = '${only}'` : ""}${source && table === "mcq_sets" ? ` AND source_type = '${source}'` : ""} ORDER BY "${order}" DESC NULLS LAST LIMIT ${limit}`;
    label = `${table}|${cols.join(",")}|${order}|${limit}|${only}|${source}`;
  }
  const cache = caches.default;
  const key = new Request("https://site-data.ompathstudy.invalid/" + encodeURIComponent(label));
  const saved = await cache.match(key);
  const age = saved ? (Date.now() - Number(saved.headers.get("x-cached-at") || 0)) / 1000 : Infinity;
  const reply = (r, state) => { const o = new Response(r.body, r); o.headers.set("x-site-data", state); o.headers.set("Cache-Control", "public, max-age=60"); return o; };
  if (saved && age < FRESH) return reply(saved, "hit");
  const refresh = async () => {
    const url2 = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
    if (!url2) throw new Error("Database is not configured.");
    const rows = await neon(url2).query(text);
    // a topic that is not written yet may be ready a minute later, so "nothing" is never kept
    if (topic && !rows.length) return json({ rows }, 200, "miss");
    const stored = new Response(JSON.stringify({ rows }), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=604800", "x-cached-at": String(Date.now()) } });
    await cache.put(key, stored.clone());
    return stored;
  };
  // an older copy is sent at once and renewed behind the reader, so nobody waits for the database
  if (saved && waitUntil && age < 24 * 3600) { waitUntil(refresh().catch(() => undefined)); return reply(saved, "stale"); }
  try {
    return reply(await refresh(), "miss");
  } catch (error) {
    if (saved) return reply(saved, "stale");
    return json({ error: "Unavailable.", reason: String(error?.message || error).slice(0, 120) }, 503);
  }
}
