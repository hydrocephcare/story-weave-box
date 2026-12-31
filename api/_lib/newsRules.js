// What a report must pass before it may appear. The desk learns from other sites that something happened; the article is our own.
import { isSection } from "./newsHtml.js";

export const MIN_WORDS = 850;
const words = (t) => String(t || "").toLowerCase().replace(/<[^>]+>/g, " ").replace(/(\d)[,\s](?=\d{3}\b)/g, "$1").match(/[\p{L}\p{N}%.]+/gu)?.map((w) => w.replace(/^\.+|\.+$/g, "")).filter(Boolean) || [];

/** Every number in a text, with 13 392, 13,392 and 13392 read as one number and small counting words left out. */
export function numbersIn(text) {
  const plain = String(text || "").replace(/<[^>]+>/g, " ").replace(/(\d)[,\u00a0\u202f ](?=\d{3}(?!\d))/g, "$1");
  return [...new Set((plain.match(/\d+(?:\.\d+)?/g) || []).map((n) => String(Number(n))))];
}
const WORDS = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
/** How long a report has to be. A short source gives a short report: a writer who has to fill 850 words from 300 makes things up. */
export function wordsNeeded(sources, section) {
  if (!sources?.length || section === "training" || section === "health" || section === "question") return MIN_WORDS;
  return Math.max(480, Math.min(MIN_WORDS, Math.round(sources.reduce((n, s) => n + wordCount(s.text || ""), 0) * 0.7) + 300));
}
/** Figures in the news part of a report that none of the sources contains. */
export function unsupportedNumbers(report, sourceText) {
  const known = new Set(numbersIn(sourceText));
  for (const w of words(sourceText)) { const i = WORDS.indexOf(w); if (i >= 0) known.add(String(i)); }
  // the teaching part is textbook knowledge and is checked by the second reader instead
  const news = String(report.body).split(/^## For medical students/m)[0].replace(/^\d+\. /gm, "");
  return numbersIn([report.title, report.summary, ...report.key, news].join("\n")).filter((n) => Number(n) > 12 && !known.has(n));
}

/** Small figures that still state a fact: "1.2 million", "0.6 percent". */
export function unsupportedSmallFigures(report, sourceText) {
  const known = new Set(numbersIn(sourceText)), plain = `${report.title}\n${report.summary}\n${report.key.join("\n")}\n${newsPart(report)}`;
  return [...new Set([...plain.matchAll(/(?<![\d.,])(\d{1,2}(?:\.\d+)?)\s?(%|per ?cent|million|billion|thousand)/gi)].filter((m) => !known.has(String(Number(m[1])))).map((m) => m[0]))];
}
export const newsPart = (report) => String(report.body).split(/^## [^\n]*medical students/im)[0];

// Names that need no source: everyday places, dates and bodies, and the words of a heading or a sentence start are never looked at.
const PLAIN_NAMES = new Set("kenya kenyan kenyans africa african east who world health organization ministry moh sha shif january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday english kiswahili swahili i covid hiv aids tb dna rna icu ecg mri ct bmi ph uti ors level".split(" "));
/** Names of people, places, bodies and medicines in the news part that no source has: the mark of an invented detail. */
export function unsupportedNames(report, sourceText) {
  const plain = (t) => String(t).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").replace(/[\u2010-\u2015]/g, "-");
  const known = new Set((plain(sourceText).toLowerCase().match(/[a-z]+/g) || []));
  const initials = plain(sourceText).replace(/\b(?:of|the|and|for|in|on)\b/gi, " ").split(/\s+/).map((w) => w[0] || "").join("").toLowerCase();
  const text = plain([report.summary, ...report.key, newsPart(report)].join("\n")).split("\n").filter((l) => !/^#|^\|/.test(l.trim())).map((l) => l.replace(/\*\*[^*]{1,70}\*\*:?/g, ". ").replace(/^\s*(?:[-*]|\d+\.)\s+/, "")).join("\n");
  const out = new Set();
  for (const sentence of text.split(/(?<=[.!?:])\s+|\n+/)) {
    const words = sentence.match(/[A-Za-z][A-Za-z']*/g) || [];
    words.forEach((raw, at) => {
      const w = raw.replace(/'s$/i, ""), low = w.toLowerCase(), short = /^[A-Z]{2,}s?$/.test(w);
      if (!/^[A-Z]/.test(w) || w.length < 2 || (at === 0 && !short) || PLAIN_NAMES.has(low) || known.has(low) || known.has(low.replace(/s$/, "")) || known.has(`${low}s`)) return;
      if (short && initials.includes(low.replace(/s$/, ""))) return;
      out.add(w);
    });
  }
  return [...out];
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
  for (const k of [...r.key, ...sentences(r.body.split("\n").filter((l) => l && !/^\s*(?:#|\||[-*] |\d+\. )/.test(l)).slice(0, 4).join(" "))]) { if (r.summary.length >= 110) break; if (!r.summary.includes(k.trim())) r.summary = `${r.summary} ${k.trim()}`.trim(); }
  r.summary = fit(r.summary, 255, 90);
  return r;
}

/** True for each word of a text that stands in a run of nine or more words shared with the source. */
function markedWords(a, b) {
  const mark = new Uint8Array(a.length); let prev = new Uint16Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    const row = new Uint16Array(b.length + 1); let run = 0;
    for (let j = 1; j <= b.length; j++) if (a[i - 1] === b[j - 1]) { row[j] = prev[j - 1] + 1; if (row[j] > run) run = row[j]; }
    if (run >= 9) mark.fill(1, i - run, i);
    prev = row;
  }
  return mark;
}
const joined = (r) => `${r.title}\n${r.summary}\n${(r.key || []).join("\n")}\n${r.body}`;
const tooClose = (r, sources) => sources.some((s) => sharedRun(joined(r), s.text || "").length >= 9);

/** A list of signs in the same order as the source reads as a copy although no single line is one. The points of a "- " list have no
 *  order of their own, so they are given another one. Numbered steps are left alone. */
export function reorderLists(report, sources) {
  if (!tooClose(report, sources)) return report;
  const body = String(report.body || "").replace(/(?:^[-*] [^\n]*(?:\n|$)){2,}/gm, (block) => {
    if (!sources.some((s) => sharedRun(block, s.text || "").length >= 9)) return block;
    const end = block.endsWith("\n") ? "\n" : "";
    return block.trimEnd().split("\n").reverse().join("\n") + end;
  });
  return { ...report, body };
}

/** The sentences, points and rows that repeat nine or more words of a source in a row, with the place they stand in. */
export function closeSentences(report, sources) {
  const close = (t) => sources.some((s) => sharedRun(t, s.text || "").length >= 9);
  const out = [];
  for (const place of ["title", "summary"]) for (const s of place === "title" ? [report.title] : sentences(report.summary)) if (s && close(s)) out.push({ place, text: s.trim() });
  for (const k of report.key || []) if (close(k)) out.push({ place: "key", text: k });
  for (const line of String(report.body || "").split("\n")) if (line.trim() && close(line)) for (const s of /^\s*\|/.test(line) ? [line] : sentences(line)) if (close(s)) out.push({ place: "body", text: s.trim() });
  // a run that goes over the end of a sentence or a line: the sentence with most of it is said in another way
  const units = [{ place: "title", text: report.title }, ...sentences(report.summary).map((t) => ({ place: "summary", text: t })), ...(report.key || []).map((t) => ({ place: "key", text: t })),
    ...String(report.body || "").split("\n").filter((l) => l.trim()).flatMap((l) => (/^\s*\|/.test(l) ? [l] : sentences(l))).map((t) => ({ place: "body", text: t }))];
  let at = 0;
  for (const u of units) { u.from = at; at += words(u.text).length; u.to = at; u.text = String(u.text || "").trim(); }
  const all = units.flatMap((u) => words(u.text));
  const listed = (u) => out.some((o) => o.place === u.place && o.text === u.text);
  for (const s of sources) {
    const mark = markedWords(all, words(s.text || ""));
    for (let i = 0; i < mark.length; i++) {
      if (!mark[i]) continue;
      let end = i; while (end < mark.length && mark[end]) end++;
      const over = units.filter((u) => u.from < end && u.to > i && !/^#/.test(u.text));
      const share = (u) => Math.min(u.to, end) - Math.max(u.from, i);
      if (over.length && !over.some(listed)) { const u = over.sort((x, y) => share(y) - share(x))[0]; out.push({ place: u.place, text: u.text }); }
      i = end;
    }
  }
  return out;
}
/** Puts new wording in place of the old. A sentence that is still too close is taken out when `drop` is set. */
export function swapSentences(report, list, words, drop, sources) {
  const r = { ...report, key: [...report.key] };
  list.forEach((c, i) => {
    let text = String(words[i] || "").replace(/\s*\u2014\s*/g, ", ").replace(/\s+/g, " ").trim();
    if (!text || sources.some((s) => sharedRun(text, s.text || "").length >= 9)) text = drop && c.place !== "title" ? "" : c.text;
    if (c.place === "key") r.key = r.key.map((k) => (k === c.text ? text : k)).filter(Boolean);
    else r[c.place] = String(r[c.place]).replace(c.text, () => text).replace(/[ \t]{2,}/g, " ");
  });
  r.body = r.body.replace(/^\s*(?:[-*]|\d+\.)\s*$\n?/gm, "").replace(/\n{3,}/g, "\n\n");
  return r;
}

/** The parts that every answer to a question has, beside the teaching part: heading, words, what is said when it is missing, how it is written. */
export const QUESTION_PARTS = [
  ["When to see a doctor", 90, 'A section headed "When to see a doctor" is needed.', "a short line, then a list of the danger signs that need a hospital at once, then when an ordinary visit is enough"],
  ["Common questions", 160, 'A section headed "Common questions" with at least three questions is needed.', "four related questions people also ask, each on one line as **Question?** followed at once by its answer of one to three sentences; a blank line between them"],
];
/** An answer for clinicians and students says when to act fast instead of when to see a doctor. */
export const MEDIC_PARTS = [
  ["Red flags", 90, 'A section headed "Red flags" is needed.', "a short line, then a list of the findings that need action or a senior at once, each with what it may mean"],
  QUESTION_PARTS[1],
];
export const partsOfAnswer = (report) => (report.audience === "medics" ? MEDIC_PARTS : QUESTION_PARTS);
const hasPart = (body, heading) => { const part = String(body).split(/^## /m).find((p) => p.toLowerCase().startsWith(heading.toLowerCase())); return Boolean(part) && (heading !== "Common questions" || (part.match(/^\*\*[^*\n]+\?\*\*[ \t]*\S/gm) || []).length >= 3); };

/** Whole parts that are missing, so that they can be written on their own and added. */
export function missingParts(report, sources) {
  const out = [], body = String(report.body || ""), students = /^## For medical students/m.test(body) || report.section === "training";
  let short = wordsNeeded(sources, report.section) + 60 - wordCount(body) - (students ? 0 : 280);
  const heads = (body.match(/^## /gm) || []).length + (students ? 0 : 1);
  const n = Math.max(Math.ceil(short / 200), 5 - heads, 0);
  if (n) out.push({ kind: "more", count: Math.min(n, 4), words: 230 });
  if (report.section === "question") for (const [heading, words, , how] of partsOfAnswer(report)) if (!hasPart(body, heading)) out.push({ kind: "named", heading, words, how });
  if (!students) out.push({ kind: "students", count: 1, words: 320 });
  return out;
}

/** Established newsrooms. One of them is enough for an ordinary health story; outbreaks, deaths and accusations still need an official or a second source (pick.mjs). */
export const HEALTH_NEWSROOMS = new Set(["willowhealthmedia.org", "healthpolicy-watch.news", "theconversation.com", "statnews.com", "bbc.com", "bbc.co.uk", "theguardian.com", "npr.org", "kffhealthnews.org", "cbc.ca", "medicalxpress.com",
  "nation.africa", "standardmedia.co.ke", "eastleighvoice.co.ke", "capitalfm.co.ke", "capitalfm.africa", "citizen.digital", "the-star.co.ke", "kenyanews.go.ke"]);
export const SERIOUS = /\b(outbreak|epidemic|pandemic|emergency|killed|deaths?|died|dead|fatal|poison\w*|arrest\w*|accus\w*|alleg\w*|charged|court|probe|scandal|fraud\w*|corrupt\w*|traffick\w*|seiz\w*|lawsuit|detain\w*|sued)\b/i;
/** A list of reasons a report may not be published. Empty means it may. */
export function problemsWith(report, sources) {
  const out = [];
  const body = String(report.body || "");
  const n = wordCount(body);
  const question = report.section === "question";
  if (question && !/^[A-Z].{8,}\?$/.test(report.title || "")) out.push("The title must be the question.");
  if (question) for (const [heading, , missing] of partsOfAnswer(report)) if (!hasPart(body, heading)) out.push(missing);
  if (!report.title || report.title.length < (question ? 10 : 25) || report.title.length > 110) out.push("The title must be 25 to 110 characters long.");
  if (!report.summary || report.summary.length < 90 || report.summary.length > 260) out.push("The summary must be 90 to 260 characters long.");
  if (!isSection(report.section)) out.push("The section is missing.");
  const least = wordsNeeded(sources, report.section);
  if (n < least) out.push(`The article has ${n} words; at least ${least} are needed.`);
  if ((body.match(/^## /gm) || []).length < 5) out.push("At least five headed sections are needed.");
  if (!/^## For medical students/m.test(body) && report.section !== "training") out.push('A section headed "For medical students" is needed.');
  if (!Array.isArray(report.key) || report.key.length < 3 || report.key.length > 5) out.push("Three to five key points are needed.");
  if (/[\u2014]|as an ai|lorem ipsum|\bdelve\b|in conclusion/i.test(body)) out.push("Remove dashes used as pauses and stock phrases.");
  if (/\b(?:the|this) (?:article|sources?|report provided|text) (?:does|do|did|says?|states?|notes?|gives?|mentions?)\b/i.test(body)) out.push("Never write about \"the article\" or \"the source\": state the fact itself, or leave the sentence out.");
  if (/https?:\/\//.test(body)) out.push("Links belong in the source list, not in the text.");
  if (sources) {
    const official = sources.some((s) => s.official);
    const hosts = new Set(sources.map((s) => { try { return new URL(s.url).hostname.replace(/^www\./, ""); } catch { return ""; } }).filter(Boolean));
    if (!official && hosts.size < 2 && !(sources.some((s) => { try { return HEALTH_NEWSROOMS.has(new URL(s.url).hostname.replace(/^www\./, "")) && !SERIOUS.test(s.title || ""); } catch { return false; } }) && !/\b(outbreak|epidemic|pandemic)\b/i.test(report.title))) out.push("One official source or two separate sources are needed.");
    // the year we are in is not a claim
    const thisYear = String(new Date().getFullYear());
    const missing = unsupportedNumbers(report, sources.map((s) => `${s.title || ""}\n${s.text || ""}\n${s.date || ""}`).join("\n")).filter((n) => n !== thisYear);
    if (missing.length) out.push(`These figures are in no source: ${missing.slice(0, 12).join(", ")}. Remove them or use the figure in the source.`);
    if (!["training", "health", "question"].includes(report.section)) {
      const text = sources.map((s) => `${s.name || ""}\n${s.title || ""}\n${s.text || ""}\n${s.date || ""}`).join("\n");
      const names = unsupportedNames(report, text), small = unsupportedSmallFigures(report, text);
      if (names.length) out.push(`No source has these names: ${names.slice(0, 15).join(", ")}. Take out every statement that depends on them.`);
      if (small.length) out.push(`No source has these amounts: ${small.slice(0, 10).join(", ")}. Take them out.`);
    }
    for (const s of sources) {
      const run = sharedRun(`${report.title}\n${report.summary}\n${report.key.join("\n")}\n${body}`, s.text || "");
      if (run.length >= 9) out.push(`Too close to ${s.name}: "${run.words}". Say it in your own words.`);
    }
  }
  return out;
}
