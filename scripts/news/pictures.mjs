// Finds up to three openly licensed pictures for a report that no other report uses.
const API = "https://commons.wikimedia.org/w/api.php";
const OPEN = /^(cc[- ]by|cc0|cc-zero|public domain|pd)/i;
const UNFIT = /logo|icon|flag|map\b|\bmaps\b|\bmapa\b|\bcarte\b|\bkarte\b|epidemia|press (?:briefing|conference)|stamp|coin|portrait|signature|screenshot|wikipedia|article_|chart|graph|genome|phylogen|poster|cover|book|wellcome|18\d\d|19[0-6]\d|military|navy|army|air force|soldier|protest|minister|president|corpse|autopsy|dead body|donkey|animal|veterinar|livestock|cattle|\bgoats?\b|\bdogs?\b|\bcats?\b|\bhorses?\b|wildlife|museum|\bruins?\b|abandoned|\btoys?\b|cartoon/i;
/** A caption in another language, or the line a photo contest adds to every picture. */
const FOREIGN = /\b(?:del|de la|de los|una|para|des|une|dans|und|der|mit|della|nel)\b/i, CONTEST = /image with the theme|photo contest|wiki loves|^this (?:is an? )?(?:image|file|photo) (?:was|from|with)/i;
const text = (v) => String(v || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;|&#0?39;/g, "'").replace(/\s+/g, " ").trim();
const plainUrl = (u) => String(u).replace("https://thumb.wikimedia.org", "https://upload.wikimedia.org").split("?")[0];

/** The words of a search that the picture itself must name: "preterm patient care" once gave a governor at a vaccine clinic. */
const LOOSE = new Set("patient patients care health hospital workers worker micrograph medical clinic nurse nurses doctor doctors africa kenya world students student training people with from this that".split(" "));
export const subjectOf = (query) => String(query).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !LOOSE.has(w)).map((w) => w.replace(/(?:ies|es|s)$/, ""));
export function readPictures(data, used = new Set(), must = []) {
  const out = [];
  for (const p of Object.values(data?.query?.pages || {}).sort((a, b) => a.index - b.index)) {
    const i = p.imageinfo?.[0]; if (!i) continue;
    const licence = text(i.extmetadata?.LicenseShortName?.value), about = text(i.extmetadata?.ImageDescription?.value);
    const url = plainUrl(i.thumburl || i.url);
    if (i.width < 1000 || i.width < i.height * 1.1 || !/^image\/(jpeg|png)$/.test(i.mime) || !OPEN.test(licence) || UNFIT.test(`${p.title} ${about.slice(0, 200)}`) || used.has(url)) continue;
    if (must.length && !must.some((w) => `${p.title} ${about.slice(0, 400)}`.toLowerCase().includes(w))) continue;
    const first = about.split(/(?<=[.!?])\s/)[0];
    out.push({ url, caption: (first.length > 12 && first.length <= 140 && !FOREIGN.test(first) && !CONTEST.test(first) ? first : String(p.title).replace(/^File:|\.\w+$/g, "").replace(/_/g, " ").replace(/\s*\(\d+\)$/, "")).slice(0, 140), credit: `${(text(i.extmetadata?.Artist?.value) || "Wikimedia Commons").slice(0, 70)}, ${licence}`, page: `https://commons.wikimedia.org/wiki/${encodeURIComponent(String(p.title).replace(/ /g, "_"))}` });
  }
  return out;
}

export async function findPictures(queries, used, { fetchImpl = fetch, wait = 3000 } = {}) {
  const chosen = [];
  for (const q of queries) {
    if (chosen.length >= 3) break;
    // The first results are used up after a few reports, so the search goes on to later ones instead of repeating a picture.
    for (let attempt = 0, from = 0; attempt < 3; attempt++) {
      const url = `${API}?${new URLSearchParams({ action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrsearch: q, gsrlimit: "50", gsroffset: String(from), prop: "imageinfo", iiprop: "url|extmetadata|size|mime", iiurlwidth: "1280", iiextmetadatalanguage: "en", iiextmetadatafilter: "LicenseShortName|Artist|ImageDescription" })}`;
      let data = null;
      try { const r = await fetchImpl(url, { headers: { "User-Agent": "OmpathStudyNews/1.0 (https://www.ompathstudy.com)" }, signal: AbortSignal.timeout(15000) }); data = r.ok ? await r.json() : null; } catch { /* try again */ }
      if (!data || data.error) { await new Promise((s) => setTimeout(s, wait * (attempt + 1))); continue; }
      const next = readPictures(data, used, subjectOf(q))[0];
      if (next) { chosen.push(next); used.add(next.url); break; }
      if (!data.continue?.gsroffset) break;
      from = Number(data.continue.gsroffset);
    }
  }
  return chosen;
}
