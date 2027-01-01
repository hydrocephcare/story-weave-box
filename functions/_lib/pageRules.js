// Address rules an administrator (or the admin assistant) sets without a new version of the site: an address that moved for good, or one that is gone.
// Kept in app_settings under one key, read by the front door of every site. A copy stays at the edge for two minutes, and an older one serves when
// the database rests, so a rule never slows a page down or breaks it.
export const RULES_KEY = "page_rules";
export const cleanPath = (path) => { let p = String(path || "").trim(); try { p = decodeURIComponent(p); } catch { /* kept as it is */ } p = p.split(/[?#]/)[0].replace(/\/{2,}/g, "/").replace(/\/+$/, ""); return p.startsWith("/") ? p : `/${p}`; };
const SAFE = /^\/(?!\/)[^\s<>"'\\]{1,300}$/, CLOSED = /^\/(?:admin|api|assets|auth)(?:\/|$)/;
const goal = (to) => { const t = String(to || "").trim(); const own = /^https:\/\/((?:www|health|courses|pulse)\.ompathstudy\.com)(\/[^\s<>"'\\]*)?$/.exec(t); return own ? (own[1].startsWith("www.") ? cleanPath(own[2] || "/") : t) : SAFE.test(t) ? cleanPath(t) : ""; };

export function readRules(value) {
  let v = value; if (typeof v === "string") { try { v = JSON.parse(v); } catch { v = null; } }
  return { redirects: v?.redirects && typeof v.redirects === "object" ? { ...v.redirects } : {}, gone: Array.isArray(v?.gone) ? [...v.gone] : [] };
}
/** Adds and removes rules. A rule can never touch the admin, the home page or itself, and chains are shortened to one jump. */
export function mergeRules(old, { redirects = [], gone = [], remove = [] } = {}) {
  const now = readRules(old), home = (p) => p === "/" || CLOSED.test(p);
  for (const r of remove) { const p = cleanPath(r); delete now.redirects[p]; now.gone = now.gone.filter((g) => g !== p); }
  for (const r of redirects) {
    const from = cleanPath(r?.from), to = goal(r?.to);
    if (!SAFE.test(from) || home(from) || !to || CLOSED.test(to) || from === to) continue;
    now.gone = now.gone.filter((g) => g !== from && g !== to);
    delete now.redirects[to];
    now.redirects[from] = to;
    for (const [k, v] of Object.entries(now.redirects)) if (v === from) now.redirects[k] = to;
  }
  for (const g of gone) { const p = cleanPath(g); if (SAFE.test(p) && !home(p)) { delete now.redirects[p]; if (!now.gone.includes(p)) now.gone.push(p); } }
  return now;
}
/** { to } or { gone: true } or null for an address. */
export function ruleFor(rules, path) {
  const p = cleanPath(path);
  if (Object.hasOwn(rules.redirects, p)) return { to: rules.redirects[p] };
  return rules.gone.includes(p) ? { gone: true } : null;
}

const EDGE = "https://page-rules.ompathstudy.invalid/v1";
let kept = { at: 0, rules: readRules(null) };
/** The rules now. `read` asks the database; it is called at most once in two minutes for each place. */
export async function currentRules(read, waitUntil) {
  if (Date.now() - kept.at < 120_000) return kept.rules;
  const cache = globalThis.caches?.default, key = new Request(EDGE);
  const saved = await cache?.match(key).catch(() => undefined), age = saved ? Date.now() - Number(saved.headers.get("x-at") || 0) : Infinity;
  const fresh = async () => {
    const rules = readRules(await read());
    kept = { at: Date.now(), rules };
    await cache?.put(key, new Response(JSON.stringify(rules), { headers: { "content-type": "application/json", "cache-control": "public, max-age=604800", "x-at": String(Date.now()) } })).catch(() => undefined);
    return rules;
  };
  if (saved) {
    const rules = readRules(await saved.json().catch(() => null));
    kept = { at: Date.now() - Math.min(age, 90_000), rules };
    if (age > 120_000) { const work = fresh().catch(() => undefined); if (waitUntil) waitUntil(work); }
    return rules;
  }
  // the first visitor at a place never waits for the database: the page is served while the rules are fetched
  const work = fresh().catch(() => { kept = { at: Date.now() - 90_000, rules: kept.rules }; return kept.rules; });
  return Promise.race([work, new Promise((r) => setTimeout(() => { waitUntil?.(work); r(kept.rules); }, 700))]);
}
