// Gives every topic page three or four real pictures of its own subject, from Wikimedia Commons (openly licensed, author and licence kept).
// A picture is used once on the whole site, its own name has to say what the page is about, and a topic without a fitting picture stays without one.
//   node scripts/pictures/topic-pictures.mjs [--count=400] [--minutes=100]
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { buildIndex, find, norm, partsOf, series, words } from "./match.mjs";

const API = "https://commons.wikimedia.org/w/api.php";
const AGENT = "TopicPictures/1.0 (medical education site; one request at a time)";
export const TRIED = "scripts/pictures/topic-tried.json";
const KINDS = ["article", "topic", "mcq", "flashcard", "essay"];
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const plain = (v) => String(v ?? "").replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;|&#0?39;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
export const shard = (k) => { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 16).toString(16); };

// labels in another language, and things that share a medical word but are something else (a mole that digs, a shock absorber, a depression in the ground)
const FOREIGN = /[-_ (.](fr|de|es|pt|pt-br|it|ru|zh|ar|pl|nl|cs|uk|tr|ja|ko|fa|he|sv|hu|ro|ca|eu|gl|sr|hr|bg|fi|da|no|nb|id|vi|th|hi|el|sk|sl|et|lt|lv|mk|ta|te|bn)\)?\.(svg|png|jpe?g|gif|tiff?)$/i;
const NOT_MEDICAL = /automob|vehicle|aircraft|railway|\btrain\b|motorcycle|geolog|geograph|meteorolog|sculpture|statue|\bstamp|\bcoin|heraldr|football|cricket|\bband\b|album|concert|\bfilm\b|actor|politic|parliament|soldier|\bwar\b|garden|flower|herbarium|botanical|orchid|\bbird|insect collection|\bfish\b|reptile|dinosaur|fossil|\bship\b|bridge|castle|mosque|cathedral|cuisine|recipe|cosmetic|tattoo|cosplay|meme|cartoon|comic|protest|logo|poster|infographic|slide ?show|powerpoint|certificate|signature|diploma|conference|meeting|workshop|award|wellcome|tonic\b|advert|trade card|patent medicine|woodcut|lithograph|beggar|world .{2,30} day|before and after|\bhospital building|\bgrave\b|cemetery|postcard|\bnavy\b|\barmy\b|military|air force|vintage|antique|walmart|drugstore|supermarket|shears|shock device|quack/i;
const MEDICAL = /anatom|medic|patholog|histolog|cytolog|disease|disorder|clinic|patient|hospital|x-?ray|radiolog|radiograph|\bct\b|\bmri\b|tomograph|ultraso|sonograph|echocardio|endoscop|microscop|micrograph|stain|bacteri|virus|viral|fung|parasit|protozoa|pharmac|drug|molecul|protein|receptor|enzyme|hormone|metabol|biochem|physiolog|neuro|cell|tissue|surg|organ\b|organs|blood|haem|hem[ao]|skin|dermat|bone|skelet|muscle|nerve|artery|vein|embryo|genetic|immun|vaccin|symptom|lesion|tumou?r|cancer|carcinom|syndrome|infection|dental|tooth|ophthalm|\beye\b|gyn(a|e)|obstet|pregnan|nursing|health|chemical structure|skeletal formula|blausen|bruceblaus|gray's|openstax|servier|national institutes|cdc|phil/i;

export function readFiles(data) {
  const out = {};
  for (const p of Object.values(data?.query?.pages ?? {})) {
    const i = p.imageinfo?.[0]; if (!i?.url || !/^image\/(jpeg|png|svg\+xml)$/.test(i.mime)) continue;
    const m = i.extmetadata ?? {}, f = i.url.split("?")[0].replace(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//, "");
    if (!/^[0-9a-f]\/[0-9a-f]{2}\/[^/]+$/.test(f)) continue;
    const x = { u: i.user ?? "", c: plain(m.Artist?.value).slice(0, 80), w: i.width, h: i.height, l: plain(m.LicenseShortName?.value), d: plain(m.ImageDescription?.value).slice(0, 400), g: String(m.Categories?.value ?? "") };
    if (fits(f, x)) out[f] = x;
  }
  return out;
}
/** Large enough, in English, and medical. Whether it is about the subject is decided by match.mjs. */
export function fits(f, x) {
  let name = f.split("/").pop(); try { name = decodeURIComponent(name); } catch { return false; }
  if (x.w < 520 && !/\.svg$/i.test(f)) return false;
  if (FOREIGN.test(name) || /[^\u0000-\u024f\u2010-\u201f\u0370-\u03ff]/.test(name)) return false;
  const about = `${name} ${x.d} ${x.g}`;
  return !NOT_MEDICAL.test(`${name} ${x.g}`.replace(/[_-]+/g, " ")) && MEDICAL.test(about.replace(/_/g, " "));
}
/** Three pictures for a page, four for a long one. */
export const goal = (sections) => (sections >= 13 ? 4 : 3);
export const caption = (f, x) => {
  let d = x.d.replace(/^(English|edit|Description)\s*:?\s*/i, "").replace(/\s*(See a full animation of this medical topic|Animation in the reference|Related images?|This image was donated|Image or illustration from the book).*$/i, "").replace(/\[ ?\d+ ?\]/g, "").trim();
  if (d.length > 170) d = d.slice(0, 170).replace(/[^.]*$/, "") || d.slice(0, 160).replace(/\s+\S*$/, "") + "…";
  if (d.length < 8 || /^(caption|name|description|file)\s*:|https?:|[^\u0000-\u024f\u2010-\u2030\u0370-\u03ff]/i.test(d)) { try { d = decodeURIComponent(f.split("/").pop()); } catch { d = f.split("/").pop(); } d = d.replace(/\.[a-z]+$/i, "").replace(/^Blausen_\d+_?/i, "").replace(/\(\d+\)|\d{4,}/g, "").replace(/_/g, " ").replace(/\s+/g, " ").trim(); }
  return d.replace(/^./, (c) => c.toUpperCase());
};
/** The words that a file name must hold. Null when the name of the topic says too little to search with. */
export function searchFor(name) {
  const clean = String(name).replace(/\([^)]*\)/g, " ").replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/-/g, " ").replace(/\s+/g, " ").trim();
  const keep = clean.split(" ").filter((w) => w.length > 2 && !/^(the|and|for|with|from|into|vs|versus)$/i.test(w)).slice(0, 5);
  if (!keep.length || !words(clean).length) return null;
  return keep.map((w) => `intitle:${w}`).join(" ") + " filetype:bitmap|drawing";
}

async function ask(q) {
  const url = `${API}?${new URLSearchParams({ action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrlimit: "50", gsrsearch: q, prop: "imageinfo", iiprop: "url|user|extmetadata|size|mime", iiextmetadatafilter: "LicenseShortName|Artist|ImageDescription|Categories", maxlag: "5" })}`;
  for (let n = 0; n < 3; n++) {
    try { const r = await fetch(url, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(25_000) }); if (r.ok) { const j = await r.json(); if (!j.error) return j; } if (r.status === 403) return null; if (r.status === 429) await sleep(Math.min(120, Number(r.headers.get("retry-after")) || 45) * 1000); } catch { /* try again */ }
    await sleep(4000 * (n + 1));
  }
  return null;
}

/** Two files of one set ("… 1", "… (2)", "front" and "back", "left" and "right") look the same to a reader. */
export const sameSet = (f) => series(f).replace(/\b(front|back|left|right|anterior|posterior|before|after|view|unlabell?ed|svg|png)\b/g, " ").replace(/\s+/g, " ").trim();

async function main() {
  const arg = (n, d) => Number(process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1]) || d;
  const count = arg("count", 400), until = Date.now() + arg("minutes", 100) * 60_000;
  const reg = Object.fromEntries(KINDS.map((k) => [k, readJson(`public/pictures/${k}.json`, {})]));
  const more = Object.fromEntries([..."0123456789abcdef"].map((c) => [c, readJson(`public/pictures/more/topic-${c}.json`, {})]));
  const credits = Object.fromEntries([..."0123456789abcdef"].map((c) => [c, readJson(`public/pictures/credits/topic-${c}.json`, {})]));
  const used = new Set(readJson("scripts/pictures/reserved.json", [])), usedSeries = new Set([...used].map(series));
  const take = (f) => { used.add(f); usedSeries.add(series(f)); };
  for (const r of [...Object.values(reg), ...Object.values(more)]) for (const refs of Object.values(r)) for (const x of refs) take(x.slice(2));
  const tried = readJson(TRIED, {}), wanted = readJson("src/data/topicDemand.json", { views: {} }).views, today = new Date().toISOString().slice(0, 10);
  const own = (s) => [...(reg.topic[s] ?? []), ...(more[shard(s)][s] ?? [])];
  const topics = readJson("public/topics/index.json", []).map((t) => {
    const p = readJson(`public/topics/${t.s}.json`, {});
    return { slug: t.s, names: [...new Set([t.n, p.ai?.title && p.ai.title.length < 45 ? p.ai.title : "", ...(p.ai?.aka ?? []), ...(t.a ?? [])].filter((n) => n && String(n).length > 3))].slice(0, 4), area: `${t.c} ${p.ai?.subject ?? ""}`, need: goal(p.ai?.sections?.length ?? 0) };
  });
  const todo = topics.filter((t) => own(t.slug).length < t.need && !(tried[t.slug] && Date.now() - Date.parse(tried[t.slug]) < 60 * 86_400_000)).sort((a, b) => (wanted[b.slug] ?? 0) - (wanted[a.slug] ?? 0)).slice(0, count);
  console.log(`${topics.length} topics, ${topics.filter((t) => own(t.slug).length >= t.need).length} have their pictures; looking for ${todo.length}.`);
  let given = 0, helped = 0, silent = 0;
  // The match compares how rare each word is, so it needs the finds of many topics together.
  for (let from = 0; from < todo.length && Date.now() < until && silent < 5; from += 80) {
    const part = todo.slice(from, from + 80), bank = {}, answered = new Set();
    for (const t of part) {
      const asked = new Set();
      for (const n of t.names) for (const v of [n, norm(n)]) { const q = searchFor(v); if (q && asked.size < 3) asked.add(q.toLowerCase()); }
      let ok = asked.size === 0;
      // a plural or a rare spelling finds nothing by file name, so the last question looks in the descriptions; the match still asks for the name
      for (const q of [...asked, ""]) { if (!q) { if (t.names.some((n) => Object.keys(bank).some((f) => words(n).every((w) => norm(f).includes(w))))) continue; } const data = await ask(q || `${norm(t.names[0]).replace(/[^a-z0-9 ]+/g, " ")} filetype:bitmap|drawing`); if (data) { ok = true; silent = 0; Object.assign(bank, readFiles(data)); } else silent++; await sleep(1100); if (silent >= 5) break; }
      if (ok) answered.add(t.slug);
      if (silent >= 5 || Date.now() > until) break;
    }
    const ix = buildIndex(bank);
    for (const t of part) {
      if (!answered.has(t.slug)) continue;
      const before = own(t.slug).length, options = { used, usedSeries, pathology: /patholog|onco|haemat|hemat|histolog|cytolog/i.test(`${t.area} ${t.names[0]}`), parts: partsOf(t.names.join(" ")), strict: true };
      const sets = new Set(own(t.slug).map((x) => sameSet(x.slice(2))));
      for (let i = before; i < t.need; i++) {
        let pick = null;
        for (const n of t.names) { pick = find(ix, n, options).find((h) => !sets.has(sameSet(h.p.f)))?.p; if (pick) break; }
        if (!pick) break;
        take(pick.f); sets.add(sameSet(pick.f)); given++;
        const ref = `${pick.x.w >= 1000 || /\.svg$/i.test(pick.f) ? "C" : "c"}:${pick.f}`, s = shard(t.slug);
        if (!reg.topic[t.slug]?.length) reg.topic[t.slug] = [ref]; else (more[s][t.slug] ??= []).push(ref);
        (credits[s][t.slug] ??= []).push([pick.x.c.replace(/\s*\(talk.*$/i, "").slice(0, 60) || "Wikimedia Commons", pick.x.l, caption(pick.f, pick.x)]);
      }
      if (own(t.slug).length > before) helped++;
      tried[t.slug] = today;
    }
    console.log(`${Math.min(from + 80, todo.length)} looked at: ${given} pictures for ${helped} topics so far.`);
  }
  if (silent >= 5) console.log("The picture library does not answer now; the rest waits for the next run.");
  fs.mkdirSync("public/pictures/more", { recursive: true });
  fs.writeFileSync("public/pictures/topic.json", JSON.stringify(reg.topic));
  for (const c of "0123456789abcdef") { fs.writeFileSync(`public/pictures/more/topic-${c}.json`, JSON.stringify(more[c])); fs.writeFileSync(`public/pictures/credits/topic-${c}.json`, JSON.stringify(credits[c])); }
  fs.writeFileSync(TRIED, JSON.stringify(tried) + "\n");
  const spread = {}; for (const t of topics) { const n = own(t.slug).length; spread[n] = (spread[n] ?? 0) + 1; }
  console.log("Pictures on a topic page, and how many topics have that many:", JSON.stringify(spread));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
