import { neon } from "@neondatabase/serverless";
const COLUMNS = "slug,title,kind,organiser,summary,details,place,country,online,open_to,levels,courses,topics,opens_on::text,closes_on::text,closes_time,starts_on::text,ends_on::text,dates,cost,free,apply_url,source_url,source_name,image,checked_at,created_at,updated_at";
const FRESH = 300, KEY = "https://next-data.ompathstudy.invalid/published-v1";
export const nextDb = (env) => { const url = env?.DATABASE_URL || globalThis.process?.env?.DATABASE_URL || globalThis.process?.env?.NEON_DATABASE_URL; if (!url) throw new Error("Database is not configured."); return neon(url); };
/** Every published opportunity, closed ones of the last months too. Kept at the edge for five minutes; an older copy serves while the database rests. */
export async function published(env, waitUntil) {
  const cache = globalThis.caches?.default, key = new Request(KEY), saved = await cache?.match(key).catch(() => undefined), age = saved ? (Date.now() - Number(saved.headers.get("x-at") || 0)) / 1000 : Infinity;
  if (saved && age < FRESH) return saved.json();
  const read = async () => {
    const rows = await nextDb(env).query(`SELECT ${COLUMNS} FROM public.opportunities WHERE status IN ('published','closed') AND coalesce(ends_on, closes_on, starts_on, current_date) > current_date - 200 ORDER BY closes_on NULLS LAST, starts_on NULLS LAST LIMIT 1500`);
    await cache?.put(key, new Response(JSON.stringify(rows), { headers: { "content-type": "application/json", "cache-control": "public, max-age=604800", "x-at": String(Date.now()) } })).catch(() => undefined);
    return rows;
  };
  if (saved && waitUntil && age < 86_400) { waitUntil(read().catch(() => undefined)); return saved.json(); }
  try { return await read(); } catch (e) { if (saved) return saved.json(); throw e; }
}
export const linkKey = (url) => { try { const u = new URL(url); return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${/[?&](id|p|application_form)=/.test(u.search) ? u.search : ""}`.toLowerCase(); } catch { return ""; } };
