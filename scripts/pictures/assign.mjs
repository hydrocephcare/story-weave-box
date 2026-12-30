// Gives every note, topic, MCQ set, card deck and essay set its own picture, and notes up to three. Run: node scripts/pictures/assign.mjs <items.json> <bank.json> [--fresh]
// A file is used once on the whole site. What was given before is kept, so a page does not change its picture; only new items are served.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildIndex, find, norm, partsOf, series, words } from "./match.mjs";
import { THEMES } from "./themes.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), OUT = path.join(ROOT, "public/pictures");
const [itemsFile, bankFile] = process.argv.slice(2), fresh = process.argv.includes("--fresh");
const items = JSON.parse(fs.readFileSync(itemsFile, "utf8")), bank = JSON.parse(fs.readFileSync(bankFile, "utf8"));
const KINDS = { a: "article", t: "topic", m: "mcq", f: "flashcard", e: "essay" };
const key = (it) => (it.k === "t" ? it.id : it.id.slice(0, 12));
const shard = (k) => { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 16).toString(16); };
const reg = Object.fromEntries(Object.values(KINDS).map((k) => { const f = path.join(OUT, `${k}.json`); return [k, !fresh && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {}]; }));
const used = new Set(), usedSeries = new Set();
const take = (f) => { used.add(f); usedSeries.add(series(f)); };
// pictures pinned to one place in the code: never given out, and taken back if they were
const reserved = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/pictures/reserved.json"), "utf8")));
for (const f of reserved) take(f);
for (const r of Object.values(reg)) for (const k of Object.keys(r)) { r[k] = r[k].filter((x) => !reserved.has(x.slice(2))); if (!r[k].length) delete r[k]; }
for (const r of Object.values(reg)) for (const refs of Object.values(r)) for (const x of refs) take(x.slice(2));
// the further pictures of topic pages (topic-pictures.mjs)
const MORE = path.join(OUT, "more"); for (const f of fs.existsSync(MORE) ? fs.readdirSync(MORE) : []) for (const refs of Object.values(JSON.parse(fs.readFileSync(path.join(MORE, f), "utf8")))) for (const x of refs) take(x.slice(2));
for (const c of Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, "docs/unit-image-credits.json"), "utf8")))) usedSeries.add(series(c.file.replace(/^File:/, "").replace(/ /g, "_")));

const ix = buildIndex(bank);
const pathology = (it) => /patholog|onco|haemat|hemat|histolog|cytolog/i.test(`${it.cat} ${it.title}`);
const ref = (p) => `${p.x.w >= 1000 || /\.svg$/i.test(p.f) ? "C" : "c"}:${p.f}`;
const give = (it, p) => { take(p.f); (reg[KINDS[it.k]][key(it)] ??= []).push(ref(p)); };
const stats = {};
const has = (it) => reg[KINDS[it.k]][key(it)]?.length ?? 0;

/** The subject itself, then the parts of the title, then what the note's own headings are about. */
function subjectPicture(it, extra = []) {
  const o = { used, usedSeries, pathology: pathology(it), parts: partsOf(`${it.title} ${it.subs.join(" ")}`) };
  // one everyday word ("sites", "growth") says nothing: a lone word has to be a rare one
  const telling = (s, least) => { const ws = words(s).filter((w) => ix.post.has(w)); return ws.reduce((n, w) => n + ix.idf(w), 0) >= least || (it.k === "t" && (s === it.subs[0] || ALSO[it.id]?.includes(s))) || words(it.title).every((w) => ws.includes(w)); };
  for (const s of it.subs) { if (!telling(s, 5)) continue; const h = find(ix, s, o)[0]; if (h) return h.p; }
  for (const s of it.subs.slice(0, 2)) { // a long name: its two or its one most specific word
    const ws = words(s).filter((w) => ix.post.has(w)).sort((a, b) => ix.idf(b) - ix.idf(a));
    if (ws.length > 2 && ix.idf(ws[0]) + ix.idf(ws[1]) > 11) { const h = find(ix, ws.slice(0, 2).join(" "), o)[0]; if (h) return h.p; }
  }
  for (const s of extra) { if (!telling(s, 9)) continue; const h = find(ix, s, o)[0]; if (h) return h.p; }
  return null;
}
/** A paper or whole-unit set: its title names no single subject. */
const general = (it) => /\b(weekly|make-?up|past paper|end of year|semester|mcq bank|question bank|must-?know|CAT\s*\d*\b.*(mcqs?|quiz|paper)|spot exam|paper (i|ii|1|2))\b/i.test(it.title) || !it.subs.length || it.subs.every((s) => words(s).length === 0 || norm(it.unit).includes(norm(s)));
const cursor = new Map();
function themePicture(it) {
  const t = THEMES.find(([re]) => re.test(it.unit || it.cat));
  if (!t) return null;
  const list = t[1].split("|");
  const start = cursor.get(t) ?? 0;
  for (let i = 0; i < list.length; i++) { const at = (start + i) % list.length; const h = find(ix, list[at], { used, usedSeries, pathology: pathology(it), strict: true })[0]; if (h) { cursor.set(t, at + 1); return h.p; } }
  return null;
}
// the topics most people open choose before anything else; some are known by another name in a picture library
const ALSO = { hypertension: ["Blood pressure", "Sphygmomanometer"], anaemia: ["Iron deficiency anemia", "Red blood cells"], epilepsy: ["Seizure", "EEG"], sepsis: ["Septic shock", "Bacteremia"], jaundice: ["Bilirubin", "Neonatal jaundice"], preeclampsia: ["Pre eclampsia", "Eclampsia"], hiv: ["HIV virus", "HIV replication"], "hiv-and-aids": ["HIV virion", "HIV"] };
for (const it of items) if (it.k === "t" && ALSO[it.id]) it.subs = [...it.subs, ...ALSO[it.id]];
const order = { a: 0, m: 1, t: 2, f: 3, e: 4 };
// chosen by eye: these pages get exactly these pictures
const PINS = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/pictures/pins.json"), "utf8"));
for (const it of items) for (const f of PINS[`${it.k}:${key(it)}`] ?? []) if (bank[f] && !used.has(f)) give(it, { f, x: bank[f] });
const queue = items.filter((i) => !has(i)).sort((x, y) => Number(y.k === "t" && y.d >= 60) - Number(x.k === "t" && x.d >= 60) || (x.k === "t" && (x.d ?? 0) >= 25 ? 0.5 : order[x.k]) - (y.k === "t" && (y.d ?? 0) >= 25 ? 0.5 : order[y.k]) || (y.d ?? 0) - (x.d ?? 0));
const why = {};
for (const pass of ["subject", "theme"]) for (const it of queue) {
  if (has(it)) continue;
  if (pass === "theme" && (it.k === "t" || !general(it))) continue; // a titled subject shows that subject or nothing: a wrong picture is worse than none
  const p = pass === "subject" ? (general(it) && !it.subs.some((s) => words(s).length > 1) ? null : subjectPicture(it, it.heads)) : themePicture(it);
  if (p) { give(it, p); why[key(it)] = pass; }
}
// notes and the most read topics: two more pictures for the text, only ones about the subject or a heading of the note
for (let slot = 1; slot < 3; slot++) for (const it of queue) {
  if (!(it.k === "a" || (it.k === "t" && (it.d ?? 0) >= 10)) || has(it) !== slot || why[key(it)] === "theme") continue;
  const p = subjectPicture({ ...it, subs: it.subs.slice(0, 1) }, (it.heads ?? []).slice((slot - 1) * 4, slot * 4));
  if (p) give(it, p);
}
fs.mkdirSync(path.join(OUT, "credits"), { recursive: true });
const cap = (f, x) => { let d = String(x.d).replace(/^(English|edit)\s*:?\s*/i, "").replace(/\s*(See a full animation of this medical topic|Animation in the reference|Related images?|Image or illustration from the book|This image was donated).*$/i, "").replace(/\[ ?\d+ ?\]/g, "").replace(/ ([.,;:])/g, "$1").trim(); if (d.length > 170) d = d.slice(0, 170).replace(/[^.]*$/, "") || d.slice(0, 160).replace(/\s+\S*$/, "") + "…"; if (d.length < 8 || /^(caption|name|description)\s*:/i.test(d)) { try { d = decodeURIComponent(f.split("/").pop()); } catch { d = f.split("/").pop(); } d = d.replace(/\.[a-z]+$/i, "").replace(/^Blausen_\d+_?/i, "").replace(/_/g, " ").trim(); } return d.replace(/^./, (c) => c.toUpperCase()); };
for (const [kind, r] of Object.entries(reg)) {
  fs.writeFileSync(path.join(OUT, `${kind}.json`), JSON.stringify(r));
  const shards = Object.fromEntries("0123456789abcdef".split("").map((c) => [c, {}]));
  for (const [k, refs] of Object.entries(r)) shards[shard(k)][k] = refs.map((x) => { const b = bank[x.slice(2)] ?? { c: "", l: "", d: "" }; return [b.c.replace(/\s*\(talk.*$/i, "").slice(0, 60), b.l, cap(x.slice(2), b)]; });
  for (const [c, v] of Object.entries(shards)) fs.writeFileSync(path.join(OUT, `credits/${kind}-${c}.json`), JSON.stringify(v));
  const all = items.filter((i) => KINDS[i.k] === kind); stats[kind] = `${all.filter(has).length}/${all.length} have one, ${all.filter((i) => has(i) > 1).length} have more, ${all.filter((i) => why[key(i)] === "theme").length} by unit`;
}
fs.writeFileSync(path.join(path.dirname(itemsFile), "missing.json"), JSON.stringify(items.filter((i) => !has(i)).map((i) => ({ k: i.k, title: i.title, subs: i.subs, d: i.d }))));
console.log(stats, "pictures used", used.size, "of", ix.pics.length);
