import { campusPlan, forReader } from "@/lib/campus";
/** Short, readable names for exam and question-bank titles, and the unit / year they belong to. */

export type SetKind = "exam" | "bank" | "past_paper";

export interface CatalogRow {
  id: string;
  title: string;
  slug: string | null;
  category: string;
  created_at: string;
  question_count: number;
  kind: SetKind;
  exam_year: string | null;
  university: string | null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** "Weekly Exam: Year 3: Medical Virology" -> "Medical Virology". */
export function examUnit(category: string): string {
  const raw = String(category || "");
  const c = raw.replace(/^(?:Weekly|Spot) Exam\s*:?\s*/i, "").replace(/^Year\s*\d\s*:\s*/i, "").trim();
  if (/Year\s*4\s*:/i.test(raw) && /^Surgery$/i.test(c)) return "General Surgery";
  return c || "General";
}

export function examYear(category: string, title = ""): number | null {
  const m = /Year\s*(\d)/i.exec(category || "") || /Year\s*(\d)/i.exec(title || "");
  return m ? Number(m[1]) : null;
}

/** A year-scoped catalogue must show only resources explicitly assigned to that year. */
export function catalogRowMatchesYear(row: Pick<CatalogRow, "category" | "title">, year: number): boolean {
  return examYear(row.category, row.title) === year;
}

/** Match common unit-name variants without allowing another academic unit through. */
export function sameExamUnit(left: string, right: string): boolean {
  const normalise = (value: string) => String(value || "").toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\bpediatrics?\b/g, "paediatrics")
    .replace(/\bgeneral surgery\b/g, "surgery")
    .replace(/[^a-z0-9]+/g, " ").trim();
  const canonical = (value: string) => {
    const result = normalise(value);
    return /^paediatrics(?: and child health)?$/.test(result) ? "paediatrics" : result;
  };
  return canonical(left) === canonical(right);
}
export function isSpotExam(title: string, category = ""): boolean {
  return /spot\s+exam/i.test(category) || /image\s+spot\s+exam/i.test(title);
}

export function isWeekly(title: string, category = ""): boolean {
  return /^Weekly\b/i.test(title) || /^Weekly Exam/i.test(category);
}

/** The date inside a weekly exam title ("... Exam - October 16, 2026 ...") as "16 Oct 2026", or null. */
export function weeklyDate(title: string): string | null {
  const m = new RegExp(`(${LONG_MONTHS.join("|")})\\s+(\\d{1,2}),?\\s+(\\d{4})`, "i").exec(title);
  if (!m) return null;
  return `${Number(m[2])} ${MONTHS[LONG_MONTHS.indexOf(m[1].toLowerCase())]} ${m[3]}`;
}

const SHORT_NAMES: [RegExp, string][] = [
  [/\b(?:pa?eds?|peds)(?=\d|\b)/gi, "Paediatrics "], [/\bha?emat\b/gi, "Haematology"], [/\beoy\b/gi, "end of year"], [/\bobs(?:tetrics)?\s*(?:&|and|\/)?\s*gyna?e?(?:col(?:ogy)?)?\b/gi, "Obstetrics and Gynaecology"], [/\bobs\b/gi, "Obstetrics"], [/\bgyna?e?\b/gi, "Gynaecology"],
  [/\b(?:imed|int\.? med)\b/gi, "Internal Medicine"], [/\bpsych\b/gi, "Psychiatry"], [/\bpharm(?:ac)?\b/gi, "Pharmacology"], [/\bpatho\b/gi, "Pathology"], [/\bbiochem\b/gi, "Biochemistry"],
];
/** File names that students gave their uploads ("paed cat21 (1)", "obs past paper") read as proper titles. A title that is already written properly is not touched. */
export function tidyTitle(raw: string): string {
  let t = String(raw || "").replace(/([a-z])&(?=[a-z])/gi, "$1 & ").replace(/\s+/g, " ").trim();
  const copied = /\s\(\d\)$/.test(t), rough = copied || /^[a-z]/.test(t) || (/^[^a-z]+$/.test(t) && (/[A-Z]{5,}/.test(t) || /\b(?:AND|OF|THE|IN)\b/.test(t))) || /\b(?:pa?eds?|peds|obs|gyna?e?|imed|ha?emat|eoy)\d*\b/i.test(t);
  if (!rough) return t;
  t = t.replace(/\s*\(\d\)$/, "").replace(/\by(?:ear)?\s?[1-6]\b/gi, " ").replace(/\bp$/i, "");
  if (/^[^a-z]+$/.test(t)) t = t.toLowerCase().replace(/\b(?:mku|uon|cat|mcqs?|saqs?|osce|piids|end sem|hiv|aids|git|gi|ecg|eeg|tb|dic|cns|cvs|copd|ckd|aki|dka|uti|sle|gerd|pud|ibd|ibs|dvt|pe|vte|mi|acs|bph|pcos|pid|aub|iugr|prom|pph|aph|icu|ent|lfts|abg|cbc|dna|rna|csf|ct|mri|ii|iii|iv)\b/g, (x) => x.toUpperCase().replace("MCQS", "MCQs").replace("SAQS", "SAQs").replace("LFTS", "LFTs"));
  for (const [re, full] of SHORT_NAMES) t = t.replace(re, full);
  t = t.replace(/\bcat\s*(\d{2})\b/gi, "CAT 20$1").replace(/\bcat\b/gi, "CAT").replace(/\bwc\b/gi, "ward CAT").replace(/\bend sem(?:ester)?\b/gi, "end of semester").replace(/\bend year\b/gi, "end of year").replace(/\s+/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** A display title without the clutter, never cut off. Weekly exams become their unit; long past-paper titles lose the course code and "with Answers". */
export function shortTitle(title: string, category = ""): string {
  return forReader(fullShortTitle(title, category));
}
function fullShortTitle(title: string, category: string): string {
  const t = tidyTitle(title);
  if (isSpotExam(t, category)) return examUnit(category) + " Spotters";
  if (isWeekly(t, category)) {
    const m = /^Weekly\s+(.+?)\s+Exam\b/i.exec(t);
    const unit = (m?.[1] || examUnit(category)).replace(/^Year\s*\d\s*:\s*/i, "").trim();
    return unit || "Weekly exam";
  }
  const s = t
    .replace(/\s*\((?:section|sections)\s+[^)]*\)\s*$/i, "")
    .replace(/\s+[—–-]\s+(?:MKU|UoN|JKUAT|KU)\b.*$/i, "")
    .replace(/\s+[—–-]\s+[A-Z]{3,5}\s?\d{3,4}\b.*$/, "")
    .replace(/\s+(?:MCQs?|Q\s*(?:&|and)\s*A)\s+(?:with|and)\s+(?:answers|explanations).*$/i, " MCQs")
    .replace(/\s+[—–-]\s+MCQ Bank$/i, " MCQs")
    .replace(/\s+/g, " ")
    .trim();
  return s || t || String(title || "");
}

/** One quiet line under the title: "Pathology · Year 3 · 30 questions". */
export function metaLine(row: Pick<CatalogRow, "category" | "title" | "question_count" | "exam_year">): string {
  const y = examYear(row.category, row.title);
  const parts = [examUnit(row.category), y && campusPlan() ? `Year ${y}` : "", row.exam_year || "", row.question_count ? `${row.question_count} questions` : ""].filter(Boolean);
  return parts.join(" · ");
}

/** Exam links go to the timed exam page, question banks to the practice page. */
export function setPath(row: Pick<CatalogRow, "id" | "slug" | "kind" | "title">): string {
  const key = (row.slug || "").trim() || row.id;
  return row.kind === "exam" ? `/exams/${key}/start` : `/mcqs/${key}`;
}

/** Prefer a past-paper label for the MCQ Library filter, but keep the resource self-paced. */
export function preferredMcqCatalogRow(current: CatalogRow | undefined, candidate: CatalogRow): CatalogRow {
  const priority: Record<SetKind, number> = { exam: 0, bank: 1, past_paper: 2 };
  return !current || priority[candidate.kind] > priority[current.kind] ? candidate : current;
}

/** Only records explicitly published to the Exam Center may start a timed attempt. */
export function isTimedExamKind(kind: string | null | undefined): boolean {
  return kind === "exam";
}

/** One display name per unit, so "Paediatrics" and "Paediatrics and Child Health" are not shown as two units. */
export function canonicalUnit(name: string): string {
  const n = String(name || "").toLowerCase();
  if (/paed|pediatr/.test(n)) return "Paediatrics and Child Health";
  if (/obstet|gynae|gynec/.test(n)) return "Obstetrics and Gynaecology";
  if (/internal med|general medicine/.test(n)) return "Internal Medicine";
  if (/^surgery$|general surgery/.test(n)) return "Surgery";
  return String(name || "");
}
