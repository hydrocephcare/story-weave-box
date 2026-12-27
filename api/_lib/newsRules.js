// What a report must pass before it may appear. The desk learns from other sites that something happened; the article is our own.
import { SECTIONS } from "./newsHtml.js";

export const MIN_WORDS = 850;
const words = (t) => String(t || "").toLowerCase().replace(/<[^>]+>/g, " ").replace(/(\d)[,\s](?=\d{3}\b)/g, "$1").match(/[\p{L}\p{N}%.]+/gu)?.map((w) => w.replace(/^\.+|\.+$/g, "")).filter(Boolean) || [];

/** Every number in a text, with 13 392, 13,392 and 13392 read as one number and small counting words left out. */
export function numbersIn(text) {
  const plain = String(text || "").replace(/<[^>]+>/g, " ").replace(/(\d)[,\u00a0\u202f ](?=\d{3}(?!\d))/g, "$1");
  return [...new Set((plain.match(/\d+(?:\.\d+)?/g) || []).map((n) => String(Number(n))))];
}
const WORDS = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
/** Figures in the news part of a report that none of the sources contains. */
export function unsupportedNumbers(report, sourceText) {
  const known = new Set(numbersIn(sourceText));
  for (const w of words(sourceText)) { const i = WORDS.indexOf(w); if (i >= 0) known.add(String(i)); }
  // the teaching part is textbook knowledge and is checked by the second reader instead
  const news = String(report.body).split(/^## For medical students/m)[0].replace(/^\d+\. /gm, "");
  return numbersIn([report.title, report.summary, ...report.key, news].join("\n")).filter((n) => Number(n) > 12 && !known.has(n));
}

/** The longest run of words that a report shares with a source. */
export function sharedRun(text, source) {
  const a = words(text), b = words(source); let best = 0, at = 0;
  let prev = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    const row = new Uint16Array(b.length + 1);
    for (let j = 1; j <= b.length; j++) if (a[i - 1] === b[j - 1]) { row[j] = prev[j - 1] + 1; if (row[j] > best) { best = row[j]; at = i; } }
    prev = row;
  }
  return { length: best, words: a.slice(at - best, at).join(" ") };
}

export const wordCount = (t) => words(t).length;

const sentences = (t) => String(t).match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?](?=\S)[^.!?]*)*[.!?]*\s*/g) || [];
/** Shortens a text at the end of a sentence, or else at a comma or a word. */
export function fit(text, max, least = 0) {
  const t = String(text || "").trim();
  if (t.length <= max) return t;
  let out = "";
  for (const s of sentences(t)) { if ((out + s).trim().length > max) break; out += s; }
  if (out.trim().length >= Math.max(least, 1)) return out.trim();
  const cut = t.slice(0, max - 1), comma = Math.max(cut.lastIndexOf(", "), cut.lastIndexOf("; "), cut.lastIndexOf(": "));
  return (comma >= Math.max(least, max * 0.6) ? cut.slice(0, comma) : cut.slice(0, cut.lastIndexOf(" "))).replace(/[\s,;:]+$/, "").replace(/\s+(?:and|or|the|a|an|of|in|to|for|with|as|by)$/i, "") + (max > 150 ? "." : "");
}

/** Repairs what needs no judgement: lengths of the title and summary, and any sentence, point or table row with a figure that no source contains. */
export function repair(report, sources) {
  const r = { ...report, key: [...(report.key || [])] };
  const text = sources.map((s) => `${s.title || ""}\n${s.text || ""}\n${s.date || ""}`).join("\n");
  const bad = (t) => unsupportedNumbers({ title: "", summary: "", key: [], body: t }, text).length > 0;
  const keep = (t) => sentences(t).filter((s) => !bad(s)).join("").trim();
  r.title = fit(r.title, 110, 25);
  r.summary = keep(r.summary); r.key = r.key.filter((k) => !bad(k));
  const [news, ...rest] = String(r.body || "").split(/^(?=## For medical students)/m);
  const lines = news.split("\n").map((line) => {
    if (!bad(line)) return line;
    if (/^\s*(?:\||[-*] |\d+\. )/.test(line)) return null;
    return /^#/.test(line) ? line.replace(/\s*\b\d[\d,.]*\b/g, "") : keep(line) || null;
  }).filter((l) => l !== null);
  // a heading or a table head left with nothing under it goes too
  r.body = (lines.join("\n").replace(/^\|[^\n]*\|\n\|[-:| ]+\|\n(?!\|)/gm, "").replace(/^## [^\n]*\n+(?=## |$(?![\s\S]))/gm, "").replace(/\n{3,}/g, "\n\n") + (rest.length ? "\n\n" + rest.join("") : "")).replace(/\n{3,}(?=## )/g, "\n\n").trim();
  for (const k of [...r.key, ...sentences(r.body.split(/^## /m)[0])]) { if (r.summary.length >= 110) break; if (!r.summary.includes(k.trim())) r.summary = `${r.summary} ${k.trim()}`.trim(); }
  r.summary = fit(r.summary, 255, 90);
  return r;
}

/** Whole parts that are missing, so that they can be written on their own and added. */
export function missingParts(report) {
  const out = [], body = String(report.body || ""), students = /^## For medical students/m.test(body) || report.section === "training";
  let short = MIN_WORDS + 60 - wordCount(body) - (students ? 0 : 280);
  const heads = (body.match(/^## /gm) || []).length + (students ? 0 : 1);
  const n = Math.max(Math.ceil(short / 200), 5 - heads, 0);
  if (n) out.push({ kind: "more", count: Math.min(n, 4), words: 230 });
  if (!students) out.push({ kind: "students", count: 1, words: 320 });
  return out;
}

/** A list of reasons a report may not be published. Empty means it may. */
export function problemsWith(report, sources) {
  const out = [];
  const body = String(report.body || "");
  const n = wordCount(body);
  if (!report.title || report.title.length < 25 || report.title.length > 110) out.push("The title must be 25 to 110 characters long.");
  if (!report.summary || report.summary.length < 90 || report.summary.length > 260) out.push("The summary must be 90 to 260 characters long.");
  if (!SECTIONS[report.section]) out.push("The section is missing.");
  if (n < MIN_WORDS) out.push(`The article has ${n} words; at least ${MIN_WORDS} are needed.`);
  if ((body.match(/^## /gm) || []).length < 5) out.push("At least five headed sections are needed.");
  if (!/^## For medical students/m.test(body) && report.section !== "training") out.push('A section headed "For medical students" is needed.');
  if (!Array.isArray(report.key) || report.key.length < 3 || report.key.length > 5) out.push("Three to five key points are needed.");
  if (/[\u2014]|as an ai|lorem ipsum|\bdelve\b|in conclusion/i.test(body)) out.push("Remove dashes used as pauses and stock phrases.");
  if (/https?:\/\//.test(body)) out.push("Links belong in the source list, not in the text.");
  if (sources) {
    const official = sources.some((s) => s.official);
    const hosts = new Set(sources.map((s) => { try { return new URL(s.url).hostname.replace(/^www\./, ""); } catch { return ""; } }).filter(Boolean));
    if (!official && hosts.size < 2) out.push("One official source or two separate sources are needed.");
    const missing = unsupportedNumbers(report, sources.map((s) => `${s.title || ""}\n${s.text || ""}\n${s.date || ""}`).join("\n"));
    if (missing.length) out.push(`These figures are in no source: ${missing.slice(0, 12).join(", ")}. Remove them or use the figure in the source.`);
    for (const s of sources) {
      const run = sharedRun(`${report.title}\n${report.summary}\n${report.key.join("\n")}\n${body}`, s.text || "");
      if (run.length >= 9) out.push(`Too close to ${s.name}: "${run.words}". Say it in your own words.`);
    }
  }
  return out;
}
