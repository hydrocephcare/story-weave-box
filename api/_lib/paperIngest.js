// Reads a contributed paper's TEXT (the browser extracts it; the file itself is never uploaded or stored),
// decides whether it is a real question paper, files it by year / unit / CAT / university, and recognises papers that are already on the site.

const STOP = new Set(["the", "a", "an", "of", "and", "or", "to", "in", "is", "are", "for", "with", "on", "by", "at", "as", "be"]);

export const UNIVERSITY_PATTERNS = [
  ["Mount Kenya University (MKU)", /\bmku\b|mount kenya/i], ["University of Nairobi (UoN)", /\buon\b|university of nairobi/i], ["Kenyatta University (KU)", /\bkenyatta university\b|\bku\b(?=\s+(?:school|exam|main))/i],
  ["JKUAT", /\bjkuat\b/i], ["Moi University", /\bmoi university\b/i], ["Maseno University", /\bmaseno\b/i], ["Egerton University", /\begerton\b/i],
  ["Kabarak University", /\bkabarak\b/i], ["Aga Khan University", /\baga khan\b/i], ["Kenya Methodist University", /\bkemu\b|methodist university/i],
];

/** Lower-case words only, punctuation and numbering stripped, so the same paper typed or scanned twice compares equal. */
export function normaliseText(text) {
  return String(text || "").toLowerCase().replace(/https?:\/\/\S+|www\.\S+/g, " ").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** The 64 smallest hashes of six-word shingles: two copies of a paper share most of them, an unrelated paper shares none. */
export function sketchOf(text, size = 64) {
  const words = normaliseText(text).split(" ").filter((w) => w && !STOP.has(w) && !/^q?\d{1,3}$/.test(w) && !/^[a-e]$/.test(w));
  if (words.length < 8) return [];
  const seen = new Set();
  for (let i = 0; i + 6 <= words.length; i++) seen.add(fnv(words.slice(i, i + 6).join(" ")));
  return [...seen].sort((a, b) => a - b).slice(0, size);
}

/** 0..1: how much of one paper's sketch also appears in the other's. */
export function similarity(a, b) {
  if (!a?.length || !b?.length) return 0;
  const set = new Set(b);
  let shared = 0;
  for (const h of a) if (set.has(h)) shared++;
  return shared / Math.min(a.length, b.length);
}

export function textHash(text) {
  const n = normaliseText(text);
  return `${fnv(n).toString(16)}${fnv(n.split("").reverse().join("")).toString(16)}${n.length.toString(16)}`;
}

/** Removes web links, email addresses and phone numbers so a contribution cannot be used to advertise. */
export function cleanContribution(text) {
  return String(text || "")
    .replace(/\u0000/g, "")
    .replace(/https?:\/\/\S+|www\.\S+/gi, "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "")
    .replace(/(?:\+?254|\b0)[17]\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/g, "")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function countQuestions(text) {
  const lines = String(text || "").split(/\n/);
  let numbered = 0;
  for (const line of lines) if (/^\s*(?:q(?:uestion)?\.?\s*)?\(?\d{1,3}[.)]\s+\S/i.test(line)) numbered++;
  const asked = (String(text).match(/\?/g) || []).length;
  return Math.max(numbered, Math.min(asked, 200));
}

export function classifyKind(text) {
  const options = (String(text).match(/^\s*\(?[a-e][.)]\s+\S/gim) || []).length;
  const questions = countQuestions(text);
  if (questions && options >= questions * 2) return "mcq";
  if (options >= 8 && /\b(?:mcq|multiple choice|single best answer|true or false)\b/i.test(text)) return "mcq";
  if (options >= 8) return "mixed";
  return "written";
}

const UNIT_HINTS = [
  [/behaviou?ral|psycholog|sociolog|medical ethics|communication skills|\bbsc\b/i, "Behavioural Sciences"],
  [/chemical pathology|clinical chemistry|chem(?:ical)? path/i, "Chemical Pathology"], [/haematolog|hematolog/i, "Haematology"],
  [/\bsurg(?:ery|ical)\b(?!\s+(?:degree|\())|\bmbsg\b/i, "General Surgery"], [/obstet|gynae?cology|\bmbog\b|labou?r|pregnan/i, "Obstetrics and Gynaecology"],
  [/paediatric|pediatric|\bpaeds?\b|\bpeds\b|\bmbpe\b|child health/i, "Paediatrics and Child Health"], [/psychiatr|\bmbps\b|mental health/i, "Psychiatry"],
  [/internal medicine|\bmbim\b|\bi ?med\b/i, "Internal Medicine"], [/pharmacolog|\bmbpl\b|drug/i, "Clinical Pharmacology"],
  [/radiolog|imaging|x-ray/i, "Radiology"], [/anatom|\bmbha\b|histolog|embryolog/i, "Anatomy"], [/physiolog|\bmbmp\b/i, "Physiology"],
  [/biochem/i, "Biochemistry"], [/microbiolog|\bmbmb\b|virolog|bacteriolog|parasitolog/i, "Microbiology"], [/patholog|haematolog/i, "Pathology"],
  [/community health|epidemiolog|public health/i, "Community Health"], [/orthop|\bent\b|ophthalm|dermatolog/i, "Surgical Subspecialties"],
  [/information technology|computer|programming|database|network|software/i, "Information Technology"], [/dental|dentist|oral/i, "Dental"],
  [/nursing|midwif/i, "Nursing"],
];

const DEGREE_NAMES = /bachelor(?:s)? of (?:medicine|pharmacy|dental surgery|science)[^.\n]{0,60}|medicine and surgery|school of medicine|\bmbchb\b|\bmbbs\b|degree of [^.\n]{0,80}/gi;

/** Scores every unit by how often its words appear (the file name counts triple); a unit needs three hits (or its name in the file name), otherwise "General". Degree names never count. */
export function guessUnit(text, fileName = "") {
  const body = String(text).slice(0, 4000).replace(DEGREE_NAMES, " ").replace(/[-_]+/g, " ");
  const name = String(fileName).replace(DEGREE_NAMES, " ").replace(/[-_]+/g, " ");
  let best = "General", bestScore = 2;
  for (const [pattern, unit] of UNIT_HINTS) {
    const g = new RegExp(pattern.source, "gi");
    const score = (body.match(g) || []).length + 3 * (name.match(g) || []).length;
    if (score > bestScore) { best = unit; bestScore = score; }
  }
  return best;
}

/** Year of study: "Year 4" in the title, or the first digit after a course code such as MBSG 4640. */
export function guessYear(text, fileName = "") {
  const head = `${fileName}\n${String(text).slice(0, 1500)}`;
  const explicit = /\b(?:year|yr|level)\s*([1-6])\b/i.exec(head) || /\b([1-6])(?:st|nd|rd|th)\s+year\b/i.exec(head);
  if (explicit) return Number(explicit[1]);
  const worded = /\b(first|second|third|fourth|fifth|sixth)\s+year\b/i.exec(head);
  if (worded) return ["first", "second", "third", "fourth", "fifth", "sixth"].indexOf(worded[1].toLowerCase()) + 1;
  const code = /\b[A-Z]{3,5}\s?([1-6])\d{3}[a-z]?\b/.exec(head);
  return code ? Number(code[1]) : null;
}

export function guessAssessment(text, fileName = "") {
  const head = `${fileName}\n${String(text).slice(0, 1500)}`.toLowerCase();
  const n = /\b(?:cat|cut|midsem|mid[- ]sem(?:ester)?)\s*(?:no\.?\s*)?([1-3])\b/.exec(head)?.[1];
  if (n) return `CAT ${n}`;
  if (/\bcat\b|continuous assessment/.test(head)) return "CAT 1";
  if (/end of (?:the )?(?:\d+(?:st|nd|rd|th) )?sem|end[- ]sem|main exam|final exam|supplementary/.test(head)) return "End of semester exam";
  return "Past paper";
}

export function guessExamYear(text, fileName = "") {
  const found = `${fileName} ${String(text).slice(0, 1500)}`.match(/\b(20[0-2]\d)\b/g) || [];
  const years = found.map(Number).filter((y) => y <= new Date().getFullYear() + 1);
  return years.length ? String(Math.max(...years)) : "";
}

export function guessUniversity(text, fileName = "") {
  const head = `${fileName}\n${String(text).slice(0, 1500)}`;
  for (const [name, pattern] of UNIVERSITY_PATTERNS) if (pattern.test(head)) return name;
  return null;
}

export function guessTitle(text, fileName, unit, assessment, examYear) {
  const firstLine = String(text).split(/\n/).map((l) => l.trim()).find((l) => l.length >= 12 && l.length <= 110 && !/^\d+[.)]/.test(l));
  const base = String(fileName || "").replace(/\.[a-z0-9]+$/i, "").replace(/[_]+/g, " ").trim();
  const tag = [unit !== "General" ? unit : "", assessment, examYear].filter(Boolean).join(" ");
  const label = base.length >= 6 ? base : firstLine || tag || "Contributed paper";
  return label.replace(/\s+/g, " ").slice(0, 120);
}

/** Looks at the text and returns a decision plus everything needed to file it. Never throws. */
export function assessContribution({ text, fileName = "" }) {
  const clean = cleanContribution(text);
  if (clean.length < 400) return { ok: false, reason: "That file has very little readable text. If it is a scan or photo, please make sure it is clear and straight, or upload a text PDF or Word file." };
  if (clean.length > 220_000) return { ok: false, reason: "That file is too large. Please upload a single paper (under about 200,000 characters)." };
  const questions = countQuestions(clean);
  const looksLikePaper = questions >= 4 || /\b(?:answer all|attempt all|time allowed|instructions to candidates|marks?\)|multiple choice|single best answer|section [a-c])\b/i.test(clean.slice(0, 3000)) && questions >= 2;
  if (!looksLikePaper) return { ok: false, reason: "This does not look like a question paper. We accept past papers, CATs, exam papers and revision questions." };
  const head = clean.slice(0, 3500);
  const outlineHits = (head.match(/\b(course (?:curriculum|outline|description|content|objectives?)|learning outcomes?|lecture schedule|teaching (?:methods?|schedule)|mode of delivery|recommended (?:reading|textbooks?)|course coordinator)\b/gi) || []).length;
  if (outlineHits >= 2 && !/\b(answer all|attempt all|time allowed|multiple choice|single best answer|instructions to candidates)\b/i.test(head)) return { ok: false, reason: "This looks like a course outline, not an exam paper. We accept past papers, CATs, exam papers and revision questions." };
  const unit = guessUnit(clean, fileName);
  const assessment = guessAssessment(clean, fileName);
  const examYear = guessExamYear(clean, fileName);
  return {
    ok: true, content: clean, questions, kind: classifyKind(clean), unit, assessment, examYear,
    year: guessYear(clean, fileName), university: guessUniversity(clean, fileName), title: guessTitle(clean, fileName, unit, assessment, examYear),
  };
}

export function slugify(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "paper";
}
