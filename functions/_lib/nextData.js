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
const GROUPS_KEY = "https://next-data.ompathstudy.invalid/groups-v1";
/** Groups that readers sent and that were checked. */
export async function groupsSent(env, waitUntil) {
  const cache = globalThis.caches?.default, saved = await cache?.match(new Request(GROUPS_KEY)).catch(() => undefined);
  if (saved && Date.now() - Number(saved.headers.get("x-at") || 0) < FRESH * 1000) return saved.json();
  const rows = await nextDb(env).query("SELECT slug, name, about, platform, url, country, who, courses FROM public.health_groups WHERE status = 'published' ORDER BY created_at DESC LIMIT 300");
  const put = cache?.put(new Request(GROUPS_KEY), new Response(JSON.stringify(rows), { headers: { "content-type": "application/json", "cache-control": "public, max-age=86400", "x-at": String(Date.now()) } })).catch(() => undefined);
  if (put && waitUntil) waitUntil(put);
  return rows;
}
export const linkKey = (url) => { try { const u = new URL(url); return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${/[?&](id|p|application_form)=/.test(u.search) ? u.search : ""}`.toLowerCase(); } catch { return ""; } };
