// Any university or college in the world, found while the student types. The names come from ROR, the open register of institutions (CC0).
// Only the typed words are sent on, and every answer is kept for a month, so the register is asked once for each search.
const clean = (s) => String(s || "").normalize("NFC").replace(/[^\p{L}\p{N} .,'&()-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 70);

const plain = (s) => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The places whose own names hold every typed word come first, then those in the reader's country; anything that matches no typed word is dropped. */
export function shape(list, country = "", typed = "") {
  const seen = new Set(), words = plain(typed).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !/^(of|the|university|college|school|and|de)$/.test(w));
  return (list || []).filter((x) => x.status === "active" && (x.types || []).some((t) => t === "education" || t === "healthcare")).map((x) => {
    const names = x.names || [], show = names.find((n) => (n.types || []).includes("ror_display"))?.value, english = names.find((n) => n.lang === "en" && (n.types || []).includes("label"))?.value;
    const at = x.locations?.[0]?.geonames_details || {};
    return { name: english || show || "", city: at.name || "", country: String(at.country_name || "").replace(/^The /, ""), code: at.country_code || "", school: (x.types || []).includes("education"), hit: words.length ? words.filter((w) => plain(names.map((n) => n.value).join(" ")).includes(w)).length / words.length : 1 };
  }).filter((x) => x.name && x.hit > 0 && !seen.has(x.name + x.code) && seen.add(x.name + x.code))
    .filter((x, _i, all) => x.hit === 1 || !all.some((y) => y.hit === 1))
    .map((x, i) => ({ ...x, rank: i - (x.hit === 1 ? 60 : 0) - (x.code === country ? 12 : 0) - (x.school ? 10 : 0) - (/^(the )?universit/i.test(x.name) || /university$/i.test(x.name) ? 6 : 0) + Math.min(x.name.length, 70) / 4 })).sort((a, b) => a.rank - b.rank).slice(0, 8)
    .map(({ name, city, country: c, code }) => ({ name, city, country: c, code }));
}

export const onRequestGet = async ({ request }) => {
  const url = new URL(request.url), q = clean(url.searchParams.get("q")), country = String(request.cf?.country || "").slice(0, 2);
  const send = (items, age) => Response.json({ items }, { headers: { "cache-control": age ? `public, max-age=${age}` : "no-store" } });
  if (q.length < 3) return send([], 3600);
  const cache = globalThis.caches?.default, key = new Request(`https://www.ompathstudy.com/_kept/institutions/${country}/${encodeURIComponent(q.toLowerCase())}`);
  const kept = await cache?.match(key).catch(() => undefined);
  if (kept) return kept;
  try {
    const ask = async (words) => { const r = await fetch(`https://api.ror.org/v2/organizations?query=${encodeURIComponent(words)}`, { headers: { "user-agent": "institution-lookup" }, signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error(String(r.status)); return (await r.json()).items || []; };
    const words = q.replace(/[()&,.'-]/g, " ").replace(/\s+/g, " ").trim();
    // as typed, and again with the last word half typed: the two together find both a whole name and the start of one
    const [whole, started] = await Promise.all([ask(words), ask(`${words}* university`).catch(() => [])]);
    const items = shape([...whole, ...started], country, q);
    const out = send(items, 2592000);
    await cache?.put(key, out.clone()).catch(() => undefined);
    return out;
  } catch { return send([], 0); } // the student can always keep what they typed
};
