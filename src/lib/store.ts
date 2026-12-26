import { supabase } from "@/integrations/supabase/client";
import { siteRpc } from "@/lib/site-data";
import { extractFirstImageFromContent, stripRichText, autoIndexUrls, SITE_URL } from "@/lib/seo";
import { getYear3Semester } from "@/lib/year3Semesters";
import { buildUnitResourceFilter, buildYearResourceFilter } from "@/lib/year-resource-filter";
import { sanitizeMcqQuestions } from "@/lib/mcq-normalization";
import { balanceBank, correctIndex as mcqCorrectIndex } from "../../supabase/functions/_shared/mcqPositions.js";
import { mergeVisualSourceImages } from "@/lib/legacy-content";
import { dedupeResourceSummaries, hasEssayContent, isPublicMcqSet, isPublicStudyTitle } from "@/lib/content-policy";
import { withTimeout } from "@/lib/withTimeout";
import { prepareNote } from "@/lib/noteClean";

export interface Article {
  id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at?: string;
  published: boolean;
  original_notes: string;
  category: string;
  is_raw?: boolean;
  meta_title?: string;
  meta_description?: string;
  og_image_url?: string;
  slug?: string;
  countdown?: any;
  html_embed?: any;
  password_protected?: boolean;
  access_password?: string;
  scheduled_at?: string | null;
  tags?: string[];
  featured_image?: string;
  reading_time_minutes?: number;
  toc_enabled?: boolean;
  comments_enabled?: boolean;
  university?: string;
  school?: string;
  lecturer?: string;
  exam_type?: string;
  exam_year?: string;
  unit?: string;
  content_kind?: string;
  content_type?: string;
  /** Where the note came from: google_drive_* for lecturers' files imported from Drive, authored for notes written on the site. */
  source_type?: string;
  semester_number?: number;
  unit_id?: string | null;
}

export interface ArticleCategory {
  id: string;
  name: string;
  created_at: string;
}

export interface FlashcardSet {
  id: string;
  title: string;
  cards: { question: string; answer: string }[];
  created_at: string;
  updated_at?: string;
  published: boolean;
  original_notes: string;
  category: string;
  is_raw?: boolean;
  meta_title?: string;
  meta_description?: string;
  og_image_url?: string;
  slug?: string;
  owner_id?: string | null;
  source_reference?: string | null;
  source_type?: string | null;
  unit_id?: string | null;
}

export interface McqSet {
  id: string;
  title: string;
  questions: { question: string; options?: string[]; correct_answer?: number; correct_answer_text?: string; explanation?: string; type?: "mcq" | "saq" | "essay"; answer?: string; model_answer?: string; marks?: number }[];
  created_at: string;
  updated_at?: string;
  published: boolean;
  original_notes: string;
  category: string;
  access_password: string;
  is_raw?: boolean;
  meta_title?: string;
  meta_description?: string;
  og_image_url?: string;
  slug?: string;
  description?: string;
  countdown?: any;
  html_embed?: any;
  password_protected?: boolean;
  scheduled_at?: string | null;
  tags?: string[];
  featured_image?: string;
  reading_time_minutes?: number;
  toc_enabled?: boolean;
  comments_enabled?: boolean;
  university?: string;
  school?: string;
  lecturer?: string;
  exam_type?: string;
  exam_year?: string;
  unit?: string;
  source_type?: string | null;
  source_reference?: string | null;
  publication_destinations?: string[];
  unit_id?: string | null;
  semester_number?: number;
}

export interface Story {
  id: string;
  title: string;
  content: string;
  category: string;
  published: boolean;
  created_at: string;
  cover_image_url?: string;
  meta_title?: string;
  meta_description?: string;
  og_image_url?: string;
  slug?: string;
}

export interface Essay {
  id: string;
  title: string;
  category: string;
  short_answer_questions: any[];
  long_answer_questions: any[];
  published: boolean;
  created_at: string;
  meta_title?: string;
  meta_description?: string;
  og_image_url?: string;
  slug?: string;
}

/**
 * Evens out where the right answers sit in a bank (see supabase/functions/_shared/mcqPositions.js): a fair bank is left as it is; an uneven or
 * patterned one has options moved (never the answer changed), with order-sensitive questions ("all of the above", ordered values, explanations that
 * name a letter) left in place. Deterministic for the same questions. The right option's text is also saved as `correct_answer_text`.
 */
export function rebalanceMcqAnswerLetters<T extends { question?: string; options?: string[]; correct_answer?: number; correct_answer_text?: string; type?: string }>(items: T[]): Array<T & { correct_answer_text?: string }> {
  if (!Array.isArray(items) || items.length === 0) return items;
  // the site grades by the saved answer text when it matches an option, so the number is brought in line with it first
  const aligned = items.map((q) => {
    if (!Array.isArray(q?.options) || typeof q.correct_answer !== "number") return q;
    const { index } = mcqCorrectIndex(q);
    return index >= 0 && index !== q.correct_answer ? { ...q, correct_answer: index } : q;
  });
  const seed = aligned.map((q) => String(q?.question || "").slice(0, 40)).join("|");
  const { questions } = balanceBank(aligned, { seed });
  return (questions as T[]).map((q: any) => {
    const isMcq = Array.isArray(q?.options) && q.options.length >= 2 && typeof q.correct_answer === "number" && q.options[q.correct_answer] !== undefined;
    return isMcq ? { ...q, correct_answer_text: q.options[q.correct_answer] } : q;
  });
}

function cleanMcqOptionText(value: string): string {
  let out = String(value || "")
    .replace(/&amp;nbsp;|&nbsp;|\u00A0/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\*+/g, "")
    .replace(/^\s*(?:option\s*)?[A-F][.)]\s*/i, "")
    .replace(/\s*(?:Answer|Correct\s*answer)\s*[:：]\s*[A-F]?.*$/i, "")
    .replace(/\s*(?:Explanation|Rationale)\s*[:：].*$/i, "")
    .replace(/\s+—\s+related\s+(?:option|finding)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (out.length > 150) {
    const concise = out.split(/\b(?:because|which|therefore|hence|as it|due to)\b/i)[0]?.trim();
    if (concise && concise.length >= 8) out = concise;
  }
  return out.slice(0, 170).replace(/[\s,;:-]+$/, "");
}

function splitCombinedOptions(options: string[], questionText = ""): string[] {
  const joined = `${questionText || ""} ${(options || []).join(" ")}`.replace(/\s+/g, " ").trim();
  if (!joined) return [];
  const firstA = joined.search(/(?:^|\s)A\s*[.)]\s*/i);
  const source = firstA >= 0 ? joined.slice(firstA) : joined;
  const matches = Array.from(source.matchAll(/(?:^|\s)([A-F])\s*[.)]\s*([\s\S]*?)(?=\s*[B-F]\s*[.)]\s*|\s*(?:Answer|Correct\s*answer|Explanation)\s*[:：]|$)/gi));
  if (matches.length >= 2) return matches.map((m) => cleanMcqOptionText(String(m[2] || ""))).filter(Boolean);
  return options.map((o) => cleanMcqOptionText(o)).filter(Boolean);
}

function balanceOptionLengths(options: string[], _correctAnswer: number): string[] {
  const clean = options.map(cleanMcqOptionText).filter(Boolean).slice(0, 5);
  const seen = new Set<string>();
  return clean.filter((opt) => {
    const key = opt.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function normalizeMcqQuestions<T extends { question?: string; options?: string[]; correct_answer?: number; correct_answer_text?: string; explanation?: string; type?: string }>(items: T[]): Array<T & { correct_answer_text?: string }> {
  if (!Array.isArray(items)) return [];
  const normalized = items.map((item) => {
    const q: any = { ...item };
    if (!Array.isArray(q.options)) return q;
    let correct = typeof q.correct_answer === "number" ? q.correct_answer : -1;
    const originalCorrectText = typeof q.correct_answer_text === "string" && q.correct_answer_text.trim()
      ? cleanMcqOptionText(q.correct_answer_text)
      : (correct >= 0 && correct < q.options.length ? cleanMcqOptionText(q.options[correct]) : "");
    const rawAll = `${q.question || ""} ${q.options.join(" ")} ${q.explanation || ""}`;
    const answerMarker = rawAll.match(/(?:Answer|Correct\s*answer)\s*[:：]\s*([A-F])/i)?.[1]?.toUpperCase();
    const split = splitCombinedOptions(q.options, q.question || "");
    if (answerMarker) {
      correct = Math.max(0, answerMarker.charCodeAt(0) - 65);
    }
    const firstOptionInQuestion = String(q.question || "").search(/\sA\s*[.)]\s*/i);
    if (firstOptionInQuestion > 6 && split.length >= 2) q.question = String(q.question).slice(0, firstOptionInQuestion).trim();
    q.question = String(q.question || "").replace(/\*+/g, "").replace(/\s*Choices:\s*$/i, "").replace(/\s+/g, " ").trim();
    const options = balanceOptionLengths(split, Math.min(Math.max(correct, 0), Math.max(0, split.length - 1)));
    const remappedByText = originalCorrectText
      ? options.findIndex((option) => option.toLocaleLowerCase() === originalCorrectText.toLocaleLowerCase())
      : -1;
    q.options = options;
    q.correct_answer = answerMarker
      ? Math.min(Math.max(correct, 0), Math.max(0, options.length - 1))
      : remappedByText;
    if (q.correct_answer >= 0) q.correct_answer_text = options[q.correct_answer];
    return q;
  });
  return rebalanceMcqAnswerLetters(sanitizeMcqQuestions(normalized) as any[]) as T[];
}

function normalizeTags(tags: string[] | undefined): string[] {
  const seen = new Set<string>();
  return (tags || []).map((t) => String(t).trim()).filter((t) => {
    const key = t.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 8);
}

function autoTagsFromText(parts: Array<string | undefined>, existing?: string[]): string[] {
  const hay = parts.filter(Boolean).join("\n");
  const tags = [...(existing || [])];
  const add = (tag: string) => {
    if (!tags.some((t) => t.toLowerCase() === tag.toLowerCase())) tags.push(tag);
  };
  add("mku");
  add("Mount Kenya University");
  if (/pathology|histopath|lesion|inflammation|neoplas/i.test(hay)) add("pathology");
  if (/pharmacology|drug|receptor|dose/i.test(hay)) add("pharmacology");
  if (/microbiology|bacter|virus|fung/i.test(hay)) add("microbiology");
  if (/anatomy|embryology|histology/i.test(hay)) add("anatomy");
  if (/physiology|cardio|respiratory|renal|endocrine/i.test(hay)) add("physiology");
  const year = hay.match(/\bYear\s*([1-6])\b/i)?.[1];
  if (year) add(`Year ${year}`);
  const category = parts[1]?.replace(/^Year\s*\d+\s*:\s*/i, "").trim();
  if (category && category !== "Uncategorized") add(category);
  return normalizeTags(tags);
}

// Medical unit categories organized by year (based on actual timetable)
export const YEAR_CATEGORIES: Record<string, string[]> = {
  "Year 1": [
    "Carbohydrate Metabolism and Bioenergetics",
    "Lipid Metabolism",
    "Nitrogen Metabolism",
    "Respiratory Physiology",
    "Neurophysiology I",
    "Gross Anatomy Head and Neck",
    "Histology Head and Neck",
    "Embryology",
    "Behavioural Sciences and Ethics",
    "Anatomy",
    "Cardiovascular Physiology",
    "Aponeurosis - Anatomy",
    "Aponeurosis - Histology",
    "Aponeurosis - Embryology",
  ],
  "Year 2": [
    "Neurochemistry",
    "Biochemistry of Microorganisms",
    "Gross Anatomy of Pelvis and Perineum",
    "Histology of Pelvis and Perineum",
    "Dissection of Pelvis and Perineum",
    "Embryology II",
    "Complement and Immunoglobulin",
    "Neurophysiology II",
    "Physiology",
    "Parasitology",
    "Microbiology",
    "Epidemiology and Statistics",
    "Clinical Biochemistry",
    "Aponeurosis - Anatomy",
    "Aponeurosis - Histology",
    "Aponeurosis - Embryology",
  ],
  "Year 3": [
    "Basic Pharmacology II",
    "Blood Transfusion",
    "Medical Virology",
    "Medical Mycology",
    "Introduction to Clinical Techniques",
    "Junior Clerkship/Practicals in General Pathology I",
    "Neuropathology",
    "Bone and Soft Tissue Pathology",
    "Breast Pathology",
    "Male Reproductive and Urinary System Pathology",
    "General Pathology",
    "Hematopathology",
    "Gastrointestinal Pathology",
    "Cardiovascular System Pathology",
    "Respiratory System Pathology",
    "Female Reproductive System Pathology",
    "Endocrine and Metabolic Pathology",
  ],
  "Year 4": [
    "Obstetrics and Gynaecology",
    "General Surgery",
    "Surgery",
    "Mental Health/Psychiatry",
    "Internal Medicine",
    "Pediatrics and Child Health",
    "Clinical Pharmacology II",
  ],
  "Year 5": [
    "Dermatology",
    "Health Informatics and Electronics",
    "Dental Health",
    "Orthopedics and Trauma",
    "Ophthalmology",
    "ENT",
    "Radiology and Imaging",
    "Anaesthesiology and Critical Care",
    "Public Health",
  ],
  "Year 6": [
    "Senior Clerkship in Pediatrics and Child Health",
    "Senior Clerkship in Reproductive Health",
    "Senior Clerkship in Internal Medicine",
    "Senior Clerkship in Mental Health",
    "Senior Clerkship in General Surgery",
    "Therapeutics",
    "Oncology and Palliative Care",
  ],
};

export const UNIT_CATEGORIES = Object.entries(YEAR_CATEGORIES).flatMap(([year, units]) =>
  units.map(u => `${year}: ${u}`)
);

export function getYearFromCategory(category: string): string | null {
  if (!category) return null;
  const match = category.match(/Year\s+(\d)/);
  return match ? `Year ${match[1]}` : null;
}

export function getYearNumber(category: string): number {
  const match = category.match(/Year\s+(\d)/);
  return match ? parseInt(match[1]) : 0;
}

export function getCategoryDisplayName(category: string): string {
  if (!category || category === "Uncategorized") return category;
  const parts = category.split(":");
  // "Weekly Exam: Year 4: Internal Medicine" is the unit "Internal Medicine", not "Year 4"
  if (parts.length > 2) return parts[parts.length - 1].trim();
  return parts.length > 1 ? parts[1].trim() : category;
}

/**
 * Content kind shown on cards/rows: past papers and CATs are "Exam",
 * question banks are "MCQ", everything else reads as "Notes".
 */
export type DisplayContentKind = "Exam" | "CAT" | "MCQ" | "Flashcards" | "Image Spot Bank" | "Essay / SAQ" | "Notes";

export function getContentKind(title: string, category = "", storedKind = ""): DisplayContentKind {
  const explicit = storedKind.trim().toLowerCase().replace(/[ _-]+/g, " ");
  if (/spot|image bank|visual bank|atlas/.test(explicit)) return "Image Spot Bank";
  if (/essay|saq|laq|written/.test(explicit)) return "Essay / SAQ";
  if (/flashcard/.test(explicit)) return "Flashcards";
  if (/\bmcq|quiz/.test(explicit)) return "MCQ";
  if (/\bcat\b/.test(explicit)) return "CAT";
  if (/exam|past paper/.test(explicit)) return "Exam";

  const t = `${title || ""} ${category || ""}`.toLowerCase();
  // Aponeurosis resources are photograph/diagram identification banks with
  // revealable answers. "Question bank" alone must never turn them into MCQs.
  if (/aponeurosis/.test(t) || /spot[ -]?(?:question|image|bank|atlas)/.test(t)) return "Image Spot Bank";
  if (/\bcat\s*\d|\bcat\b/.test(t)) return "CAT";
  if (/exam|past paper|supplementary|end of semester|mid[- ]semester/.test(t)) return "Exam";
  if (/\bmcqs?\b|multiple[ -]choice|quiz/.test(t)) return "MCQ";
  if (/\bsaqs?\b|\blaqs?\b|essay|written questions?/.test(t)) return "Essay / SAQ";
  if (/flashcard/.test(t)) return "Flashcards";
  return "Notes";
}

/**
 * Human breadcrumb for a piece of content, e.g.
 * ["Year 3", "Sem 2", "Cardiovascular System Pathology", "Exam"].
 */
export function getCategoryTrail(category: string, title = "", storedKind = ""): string[] {
  const trail: string[] = [];
  const year = getYearFromCategory(category);
  if (year) trail.push(year);
  const unit = getCategoryDisplayName(category);
  if (getYearNumber(category) === 3) {
    const sem = getYear3Semester(unit);
    if (sem) trail.push(`Sem ${sem}`);
  }
  if (unit && unit !== "Uncategorized") trail.push(unit);
  trail.push(getContentKind(title, category, storedKind));
  return trail;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function extractArticleIdFromParam(value: string): string | null {
  const normalized = String(value || "").trim();
  if (!normalized) return null;
  if (UUID_REGEX.test(normalized)) return normalized;
  const match = normalized.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:-|$)/i);
  return match?.[1] || null;
}

export function slugifyTitle(title: string): string {
  return String(title ?? "")
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function cleanPublicSlug(rawSlug: string, fallbackTitle: string, fallback = "study"): string {
  const base = (rawSlug || slugifyTitle(fallbackTitle) || fallback).trim().toLowerCase();
  return base
    .replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, "")
    .replace(/-[0-9a-f]{6,12}$/i, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || fallback;
}

/**
 * Guarantees the slug a new/edited record will publish under doesn't collide
 * with another record's public URL (buildBlogPath/buildMcqPath/etc. all strip
 * UUID prefixes and hex suffixes down to this same "clean" form, so two
 * different titles that slugify the same, or two edits of the same title,
 * would otherwise both resolve to one URL and only one record would ever be
 * reachable — this is what caused the Google "duplicate canonical" issues).
 * Appends -2, -3, ... until the clean form is unique among published rows.
 */
export async function ensureUniqueSlug(
  table: "articles" | "mcq_sets" | "flashcard_sets" | "stories",
  candidateSlug: string,
  title: string,
  fallback: string,
  excludeId?: string,
): Promise<string> {
  const clean = cleanPublicSlug(candidateSlug, title, fallback);
  const { data, error } = await supabase
    .from(table)
    .select("id, slug, title")
    .eq("published", true);
  if (error || !data) return candidateSlug || clean;

  const taken = new Set(
    data
      .filter((r: any) => r.id !== excludeId)
      .map((r: any) => cleanPublicSlug(r.slug || "", r.title || "", fallback)),
  );
  if (!taken.has(clean)) return candidateSlug || clean;

  let i = 2;
  while (taken.has(`${clean}-${i}`)) i++;
  return `${clean}-${i}`;
}

export function buildBlogPath(article: Pick<Article, "id" | "title"> & { slug?: string }): string {
  return `/blog/${cleanPublicSlug(article.slug || "", article.title, "article")}`;
}

// Keep article reads lean. `select("*")` also transfers source/OCR/admin fields
// that can be much larger than the rendered article itself.
const ARTICLE_DETAIL_COLUMNS = "id,title,content,created_at,updated_at,published,category,is_raw,meta_title,meta_description,og_image_url,slug,countdown,html_embed,password_protected,access_password,tags,featured_image,reading_time_minutes,toc_enabled,comments_enabled,university,school,lecturer,exam_type,exam_year,unit,content_kind,source_type";

const isQueuedScanPlaceholder = (content: string | null | undefined) =>
  String(content || "").trim().length < 500 && /(?:original paper scans are available|transcription is (?:being generated|queued))/i.test(String(content || ""));

/** Fetch large source scans only for placeholder pages, keeping normal reads fast. */
async function hydrateLegacySource<T extends Record<string, any> | null>(article: T): Promise<T> {
  if (!article) return article;
  const queued = isQueuedScanPlaceholder(article.content);
  const visualWithoutImages = !String(article.content || "").includes("![") && /\b(?:spot|visual atlas|image bank)\b/i.test(`${article.title || ""} ${article.content_kind || ""} ${article.content || ""}`);
  if (!queued && !visualWithoutImages) return article;
  const { data, error } = await supabase.from("articles").select("original_notes").eq("id", article.id).maybeSingle();
  if (error || !String(data?.original_notes || "").trim()) return article;
  const source = String(data!.original_notes);
  const content = queued ? source : mergeVisualSourceImages(String(article.content || ""), source);
  return { ...article, original_notes: source, content } as T;
}

/** Consolidate same-title, same-unit article versions into one canonical reader without discarding unique material. */
async function mergePublishedArticleVersions(article: Article | null): Promise<Article | null> {
  if (!article || !article.title || !article.category) return article;
  try {
    let query = supabase.from("articles").select(ARTICLE_DETAIL_COLUMNS)
      .eq("published", true).is("deleted_at", null)
      .eq("title", article.title).eq("category", article.category)
      .order("created_at", { ascending: true }).limit(30);
    query = article.unit ? query.eq("unit", article.unit) : query.is("unit", null);
    query = article.exam_year ? query.eq("exam_year", article.exam_year) : query.is("exam_year", null);
    query = article.exam_type ? query.eq("exam_type", article.exam_type) : query.is("exam_type", null);
    query = article.content_kind ? query.eq("content_kind", article.content_kind) : query.is("content_kind", null);
    query = article.source_type ? query.eq("source_type", article.source_type) : query.is("source_type", null);
    const { data, error } = await query;
    if (error || !data || data.length < 2) return article;
    const normalTitle = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const versions = (data as Article[]).filter((row) => normalTitle(row.title) === normalTitle(article.title));
    if (versions.length < 2) return article;
    const hydrated = await Promise.all(versions.map((row) => hydrateLegacySource(row)));
    const seen = new Set<string>();
    const blocks: string[] = [];
    for (const version of hydrated) {
      for (const block of String(version.content || "").split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean)) {
        const key = block.replace(/\s+/g, " ").toLowerCase();
        if (key.length > 60 && seen.has(key)) continue;
        if (key.length > 60) seen.add(key);
        blocks.push(block);
      }
    }
    const canonical = hydrated[0];
    const latest = hydrated.reduce((value, row) => Math.max(value, Date.parse(row.updated_at || row.created_at) || 0), 0);
    return {
      ...canonical,
      content: blocks.join("\n\n"),
      updated_at: latest ? new Date(latest).toISOString() : canonical.updated_at,
      featured_image: canonical.featured_image || hydrated.find((row) => row.featured_image)?.featured_image,
      og_image_url: canonical.og_image_url || hydrated.find((row) => row.og_image_url)?.og_image_url,
    };
  } catch {
    return article;
  }
}

export function buildEssayPath(essay: { id: string; title: string; slug?: string | null }): string {
  const rawSlug = typeof essay.slug === "string" ? essay.slug.trim() : "";
  return `/essays/${cleanPublicSlug(rawSlug, essay.title, "essay")}`;
}

export function buildMcqPath(set: { id: string; title: string; slug?: string | null }): string {
  const rawSlug = typeof set.slug === "string" ? set.slug.trim() : "";
  return `/mcqs/${cleanPublicSlug(rawSlug, set.title, "quiz")}`;
}

export function buildFlashcardPath(set: { id: string; title: string; slug?: string | null }): string {
  const rawSlug = typeof set.slug === "string" ? set.slug.trim() : "";
  return `/flashcards/${cleanPublicSlug(rawSlug, set.title, "flashcards")}`;
}

export function buildExamPath(exam: { id: string; title: string; slug?: string | null }): string {
  const rawSlug = typeof exam.slug === "string" ? exam.slug.trim() : "";
  // Without a stored slug, link by full id: ExamStart can't resolve a partial-id suffix.
  return `/exams/${rawSlug || exam.id}/start`;
}

export function extractIdFromParam(value: string | undefined | null): string | null {
  if (!value) return null;
  const v = String(value).trim();
  if (UUID_REGEX.test(v)) return v;
  const match = v.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:-|$)/i);
  return match?.[1] || null;
}

function toArticlePreview(row: any): Article {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    created_at: row.created_at,
    updated_at: row.updated_at,
    published: row.published,
    content: row.content ?? "",
    original_notes: row.original_notes ?? "",
    is_raw: row.is_raw ?? false,
    slug: row.slug ?? undefined,
    meta_description: row.meta_description ?? undefined,
    og_image_url: row.og_image_url ?? undefined,
    tags: row.tags ?? [],
    featured_image: row.featured_image ?? undefined,
    content_kind: row.content_kind ?? undefined,
    content_type: row.content_type ?? undefined,
    exam_year: row.exam_year ?? undefined,
    exam_type: row.exam_type ?? undefined,
    unit: row.unit ?? undefined,
    source_type: row.source_type ?? undefined,
    semester_number: row.semester_number ?? undefined,
  };
}

// ─── Cache ────────────────────────────────────────────────────────────────────
const SUMMARY_CACHE_KEY = "article_summaries_cache_v4";
const SUMMARY_CACHE_TTL = 10 * 60 * 1000; // 10 minutes — avoid re-downloading thousands of article summaries during normal navigation

let memorySummaryCache: { data: Article[]; ts: number } | null = null;

function getCachedSummaries(): Article[] | null {
  if (memorySummaryCache && Date.now() - memorySummaryCache.ts < SUMMARY_CACHE_TTL) {
    return memorySummaryCache.data;
  }
  try {
    const raw = sessionStorage.getItem(SUMMARY_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.ts && Array.isArray(parsed.data) && parsed.data.length > 0 && Date.now() - parsed.ts < SUMMARY_CACHE_TTL) {
        memorySummaryCache = { data: parsed.data, ts: parsed.ts };
        return parsed.data;
      }
    }
  } catch {}
  return null;
}

function setCachedSummaries(data: Article[]) {
  // Never persist a transient empty response (for example during a database
  // migration or brief API outage) as the site's canonical article list.
  if (data.length === 0) return;
  const entry = { data, ts: Date.now() };
  memorySummaryCache = entry;
  try {
    sessionStorage.setItem(SUMMARY_CACHE_KEY, JSON.stringify(entry));
  } catch {}
}

/**
 * Call this whenever an article is saved or deleted so the Blog page
 * immediately reflects the change instead of waiting for the TTL to expire.
 */
export function clearArticleSummaryCache() {
  memorySummaryCache = null;
  yearSummaryCache.clear();
  articleSummaryInflight.clear();
  try {
    sessionStorage.removeItem(SUMMARY_CACHE_KEY);
  } catch {}
}
// ─────────────────────────────────────────────────────────────────────────────

// Articles
export function isPublicStudyArticle(article: Pick<Article, "title">): boolean {
  return isPublicStudyTitle(article?.title);
}

async function readInPages<T>(query: any, pageSize = 500): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; offset < 100_000; offset += pageSize) {
    const { data, error } = await query.range(offset, offset + pageSize - 1);
    if (error) throw error;
    const page = (data || []) as T[];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

/** Fetch catalogue pages in small parallel batches. The query factory is
 * deliberate: PostgREST builders are mutable, so each range needs a fresh one. */
async function readInParallelPages<T>(makeQuery: () => any, pageSize = 500, concurrency = 4): Promise<T[]> {
  const rows: T[] = [];
  for (let batchOffset = 0; batchOffset < 100_000; batchOffset += pageSize * concurrency) {
    const pages = await Promise.all(Array.from({ length: concurrency }, (_, pageIndex) => {
      const offset = batchOffset + pageIndex * pageSize;
      return makeQuery().range(offset, offset + pageSize - 1);
    }));
    for (const { data, error } of pages) {
      if (error) throw error;
      rows.push(...((data || []) as T[]));
    }
    if (pages.some(({ data }) => (data || []).length < pageSize)) break;
  }
  return rows;
}

export async function getArticles(): Promise<Article[]> {
  const query = supabase
    .from("articles")
    .select(ARTICLE_DETAIL_COLUMNS)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  return readInPages<Article>(query);
}

export async function getPublishedArticles(): Promise<Article[]> {
  const query = supabase
    .from("articles")
    .select("id,title,category,created_at,updated_at,published,slug,meta_description,og_image_url,tags,featured_image,content_kind,content_type,semester_number")
    .eq("published", true)
    .or("is_raw.is.null,is_raw.eq.false")
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  return (await readInPages<Article>(query)).filter(isPublicStudyArticle);
}

const articleSummaryInflight = new Map<string, Promise<Article[]>>();
const yearSummaryCache = new Map<string, { data: Article[]; expiresAt: number }>();
const yearUnitIdCache = new Map<string, { ids: string[]; expiresAt: number }>();

async function getYearUnitIds(year: string): Promise<string[]> {
  const cached = yearUnitIdCache.get(year);
  if (cached && cached.expiresAt > Date.now()) return cached.ids;
  const yearNumber = Number(/^Year ([1-6])$/.exec(year)?.[1]);
  if (!yearNumber) return [];
  const { data: years, error: yearError } = await supabase
    .from("academic_years").select("id").eq("year_number", yearNumber).limit(1);
  if (yearError) throw yearError;
  const yearId = years?.[0]?.id;
  if (!yearId) return [];
  const { data: units, error: unitsError } = await supabase
    .from("units").select("id").eq("academic_year_id", yearId).limit(100);
  if (unitsError) throw unitsError;
  const ids = (units || []).map((unit: { id: string }) => unit.id).filter(Boolean);
  yearUnitIdCache.set(year, { ids, expiresAt: Date.now() + 5 * 60 * 1000 });
  return ids;
}


function dedupeArticleSummaryVersions(rows: Article[]): Article[] {
  const normal = (value: unknown) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const ordered = [...rows].sort((a, b) => (Date.parse(a.created_at || "") || 0) - (Date.parse(b.created_at || "") || 0));
  const unique = new Map<string, Article>();
  for (const row of ordered) {
    const key = [normal(row.title), normal(row.category), normal(row.unit), normal(row.exam_year), normal(row.exam_type), normal(row.content_kind), normal(row.source_type)].join("|");
    if (!unique.has(key)) unique.set(key, row);
  }
  return [...unique.values()].sort((a, b) => (Date.parse(b.updated_at || b.created_at || "") || 0) - (Date.parse(a.updated_at || a.created_at || "") || 0));
}

export async function getPublishedArticleSummaries(year?: string): Promise<Article[]> {
  const cacheKey = year || "__all__";
  if (!year) {
    const cached = getCachedSummaries();
    if (cached) return cached;
  } else {
    const cached = yearSummaryCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.data;
  }
  const pending = articleSummaryInflight.get(cacheKey);
  if (pending) return pending;

  const request = (async () => {
    const unitIds = year && /^Year [1-6]$/.test(year) ? await getYearUnitIds(year) : [];
    const makeQuery = () => {
      let query = supabase
        .from("articles")
        .select("id, title, category, unit_id, created_at, updated_at, published, slug, meta_description, og_image_url, tags, featured_image, content_kind, content_type, source_type, semester_number")
        .eq("published", true)
        .or("is_raw.is.null,is_raw.eq.false")
        .is("deleted_at", null)
        .order("updated_at", { ascending: false });

      if (year && /^Year [1-6]$/.test(year)) {
        query = query.or(buildYearResourceFilter(year, unitIds));
      }
      return query;
    };

    const data = await readInParallelPages<any>(makeQuery);
    const result = dedupeArticleSummaryVersions(data.map((row) => toArticlePreview(row)).filter(isPublicStudyArticle));
    if (!year) setCachedSummaries(result);
    else if (result.length) yearSummaryCache.set(cacheKey, { data: result, expiresAt: Date.now() + SUMMARY_CACHE_TTL });
    return result;
  })();

  articleSummaryInflight.set(cacheKey, request);
  try { return await request; }
  finally { if (articleSummaryInflight.get(cacheKey) === request) articleSummaryInflight.delete(cacheKey); }
}

export async function searchPublishedArticles(queryText: string, year?: string, unit?: string): Promise<Article[]> {
  const q = queryText.trim();
  if (!q) return [];

  const safeQ = q.replace(/[,%]/g, " ").slice(0, 80);
  const tsQuery = safeQ.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 1).slice(0, 6).join(" & ");
  let query = supabase
    .from("articles")
    .select("id, title, category, unit_id, created_at, updated_at, published, slug, meta_description, og_image_url, tags, featured_image, content_kind, content_type, source_type, exam_year, exam_type, unit")
    .eq("published", true)
    .or("is_raw.is.null,is_raw.eq.false")
    .is("deleted_at", null)
    .or(`title.ilike.%${safeQ}%,category.ilike.%${safeQ}%,meta_description.ilike.%${safeQ}%,content_fts.fts.${tsQuery || safeQ}`)
    .order("updated_at", { ascending: false })
    .limit(20); // keep public search payloads bounded; the UI can request a narrower query

  if (year && /^Year [1-6]$/.test(year)) {
    const unitIds = await getYearUnitIds(year);
    query = query.or(buildYearResourceFilter(year, unitIds));
  }

  if (unit) {
    // Prefer the canonical unit relationship; retain exact-category matching for legacy rows.
    const { data: unitRows, error: unitError } = await supabase
      .from("units").select("id").eq("legacy_category", unit).limit(1);
    if (unitError) throw unitError;
    const unitId = unitRows?.[0]?.id;
    query = query.or(buildUnitResourceFilter(unitId || null, unit));
  }

  const { data, error } = await query;
  if (error) throw error;

  return dedupeArticleSummaryVersions((data || []).map((row) =>
    toArticlePreview({
      ...row,
      content: row.meta_description || "",
    }),
  ).filter(isPublicStudyArticle));
}

export async function getArticleById(id: string): Promise<Article | null> {
  const { data, error } = await supabase
    .from("articles")
    .select(ARTICLE_DETAIL_COLUMNS)
    .eq("id", id)
    .eq("published", true)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  return hydrateLegacySource(data as Article | null);
}

async function fetchArticleBySlugOrId(slugOrId: string): Promise<Article | null> {
  const normalizedParam = decodeURIComponent(String(slugOrId || "")).trim().toLowerCase();
  if (!normalizedParam) return null;

  const explicitId = extractArticleIdFromParam(normalizedParam);
  if (explicitId) {
    const { data, error } = await supabase
      .from("articles")
      .select(ARTICLE_DETAIL_COLUMNS)
      .eq("id", explicitId)
      .eq("published", true)
      .is("deleted_at", null)
      .maybeSingle();
    if (error) throw error;
    return mergePublishedArticleVersions(await hydrateLegacySource(data as Article | null));
  }

  const { data: slugMatches, error: slugError } = await supabase
    .from("articles")
    .select(ARTICLE_DETAIL_COLUMNS)
    .or(`slug.eq.${normalizedParam},slug.ilike.%-${normalizedParam}`)
    .eq("published", true)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (slugError) throw slugError;

  const slugMatch = slugMatches?.[0];
  if (slugMatch) return mergePublishedArticleVersions(await hydrateLegacySource(slugMatch as unknown as Article));

  // Some imported Year 4 links were created before the final uniqueness suffix
  // was added to the canonical slug. Resolve the stable slug prefix as well.
  const { data: slugPrefixMatches, error: slugPrefixError } = await supabase
    .from("articles")
    .select(ARTICLE_DETAIL_COLUMNS)
    .ilike("slug", normalizedParam + "-%")
    .eq("published", true)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (slugPrefixError) throw slugPrefixError;
  const slugPrefixMatch = slugPrefixMatches?.[0];
  if (slugPrefixMatch) return mergePublishedArticleVersions(await hydrateLegacySource(slugPrefixMatch as unknown as Article));

  // Year 4 Google Drive ingestion may temporarily expose the source/file ID
  // in a generated link before the canonical Ompath slug is assigned. Resolve
  // that identifier here so imported articles never fall through to
  // "Article unavailable".
  const { data: sourceMatches, error: sourceError } = await supabase
    .from("articles")
    .select(ARTICLE_DETAIL_COLUMNS)
    .eq("source_reference", slugOrId)
    .eq("published", true)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (sourceError) throw sourceError;
  const sourceMatch = sourceMatches?.[0];
  if (sourceMatch) return mergePublishedArticleVersions(await hydrateLegacySource(sourceMatch as unknown as Article));

  const { data, error } = await supabase
    .from("articles")
    .select("id, title")
    .eq("published", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) throw error;

  const exactMatch = (data || []).find((row: any) => slugifyTitle(row.title) === normalizedParam);
  const startsWithMatch = exactMatch || (data || []).find((row: any) => slugifyTitle(row.title).startsWith(normalizedParam));
  if (!startsWithMatch) return null;

  return mergePublishedArticleVersions(await getArticleById(startsWithMatch.id));
}

const articleDetailCache = new Map<string, Article | null>();
const articleRequestCache = new Map<string, Promise<Article | null>>();

/** Deduplicate article requests and retain opened articles for instant back/forward navigation. */
export function getArticleBySlugOrId(slugOrId: string): Promise<Article | null> {
  const key = decodeURIComponent(String(slugOrId || "")).trim().toLowerCase();
  if (!key) return Promise.resolve(null);
  if (articleDetailCache.has(key)) return Promise.resolve(articleDetailCache.get(key) ?? null);
  const pending = articleRequestCache.get(key);
  if (pending) return pending;
  const request = fetchArticleBySlugOrId(key).then((article) => {
    articleDetailCache.set(key, article);
    if (article) {
      articleDetailCache.set(article.id.toLowerCase(), article);
      if (article.slug) articleDetailCache.set(article.slug.toLowerCase(), article);
    }
    return article;
  }).finally(() => articleRequestCache.delete(key));
  articleRequestCache.set(key, request);
  return request;
}

export function prefetchArticle(slugOrId: string): void {
  void getArticleBySlugOrId(slugOrId).catch(() => {});
}

/**
 * Trim a description to maxLength without cutting mid-word or mid-sentence.
 * Prefers the last sentence boundary before maxLength; falls back to a
 * word boundary so meta descriptions never end in dangling fragments.
 */
export function truncateOnWordBoundary(text: string, maxLength: number): string {
  const value = String(text || "").trim();
  if (value.length <= maxLength) return value;
  const cut = value.slice(0, maxLength);
  const sentenceCut = cut.search(/[.!?](?=\s|$)[^]*$/);
  const sentenceEnd = cut.lastIndexOf(". ");
  const bang = cut.lastIndexOf("! ");
  const q = cut.lastIndexOf("? ");
  const bestSentence = Math.max(sentenceEnd, bang, q);
  if (bestSentence >= maxLength * 0.55) {
    return cut.slice(0, bestSentence + 1).replace(/\s+$/, "");
  }
  const lastSpace = cut.lastIndexOf(" ");
  const body = lastSpace > maxLength * 0.55 ? cut.slice(0, lastSpace) : cut;
  return `${body.replace(/[\s,;:—–-]+$/, "")}…`;
}

export async function saveArticle(article: Omit<Article, "id"> & { id?: string }): Promise<Article> {
  // Nothing messy or empty goes live. The text is cleaned first; what still fails is kept as a draft when it is new, and refused with the reason when it already exists.
  if (article.published) {
    const about = { title: article.title, kind: String((article as { content_kind?: string | null }).content_kind || (article as { content_type?: string | null }).content_type || ""), existing: Boolean(article.id) };
    const ready = prepareNote(article.content || "", about);
    if (ready.reasons.length && article.id) throw new Error(`Not published: ${ready.reasons.join(", ")}.`);
    article = { ...article, content: ready.content, ...(ready.reasons.length ? { published: false, is_raw: true } : {}) };
    if (ready.reasons.length) console.warn(`[publish gate] kept as a draft: ${ready.reasons.join(", ")}`);
  }
  const normalizedSlug = (article.slug || slugifyTitle(article.title)).trim();
  const cat = article.category ? article.category.replace(/^Year\s*\d+:\s*/i, "").trim() : "";
  const normalizedMetaTitle = (article.meta_title?.trim() || article.title || "Study Notes").slice(0, 60);
  const generatedDescription = stripRichText(article.content || article.original_notes || "", 155);
  const providedDescription = article.meta_description?.trim() || "";
  const normalizedMetaDescription = truncateOnWordBoundary(
    (providedDescription.length >= 50 ? providedDescription : "") ||
    generatedDescription ||
    providedDescription ||
    `${article.title} — clinical study notes${cat ? " on " + cat : ""} for medical students.`,
    155,
  );
  // The first real embedded article image is the default featured image and social preview.
  // An explicitly selected featured image always takes precedence.
  const embeddedImage = extractFirstImageFromContent(article.content || "");
  const normalizedFeaturedImage = article.featured_image?.trim() || embeddedImage || null;
  const normalizedOgImage = article.og_image_url?.trim() || normalizedFeaturedImage;

  const payload = {
    title: article.title,
    content: article.content,
    published: article.published,
    original_notes: article.original_notes,
    category: article.category,
    is_raw: article.is_raw ?? false,
    slug: normalizedSlug || null,
    meta_title: normalizedMetaTitle,
    meta_description: normalizedMetaDescription,
    og_image_url: normalizedOgImage,
    featured_image: normalizedFeaturedImage,
  } as any;
  // Pass-through extra publishing settings if provided
  if (article.countdown !== undefined) payload.countdown = article.countdown;
  if (article.html_embed !== undefined) payload.html_embed = article.html_embed;
  if (article.password_protected !== undefined) payload.password_protected = article.password_protected;
  if (article.access_password !== undefined) payload.access_password = article.access_password;
  if (article.scheduled_at !== undefined) payload.scheduled_at = article.scheduled_at;
  payload.tags = autoTagsFromText([article.title, article.category, article.content, article.original_notes], article.tags);
  if (article.featured_image?.trim()) payload.featured_image = article.featured_image.trim();
  if (article.reading_time_minutes !== undefined) payload.reading_time_minutes = article.reading_time_minutes;
  if (article.toc_enabled !== undefined) payload.toc_enabled = article.toc_enabled;
  if (article.comments_enabled !== undefined) payload.comments_enabled = article.comments_enabled;
  payload.university = article.university || "Mount Kenya University";
  payload.school = article.school || "School of Medicine";
  if (article.lecturer !== undefined) payload.lecturer = article.lecturer || null;
  if (article.exam_type !== undefined) payload.exam_type = article.exam_type || null;
  if (article.exam_year !== undefined) payload.exam_year = article.exam_year || null;
  if (article.unit !== undefined) payload.unit = article.unit || null;
  if (article.unit_id !== undefined) payload.unit_id = article.unit_id || null;
  if (article.semester_number !== undefined) payload.semester_number = article.semester_number || null;

  let saved: Article;

  if (article.id) {
    const { data, error } = await supabase
      .from("articles")
      .update(payload)
      .eq("id", article.id)
      .select()
      .single();
    if (error) throw error;
    saved = data as Article;
  } else {
    const { data, error } = await supabase
      .from("articles")
      .insert(payload)
      .select()
      .single();
    if (error) throw error;
    saved = data as Article;
  }

  // Clear cache so Blog page immediately shows the updated category order
  clearArticleSummaryCache();

  if (saved.published) autoIndexUrls([`${SITE_URL}${buildBlogPath(saved)}`]);
  return saved;
}

export async function deleteArticle(id: string) {
  const { error } = await supabase.from("articles").update({ deleted_at: new Date().toISOString() } as any).eq("id", id);
  if (error) throw error;
  // Clear cache so deleted article disappears immediately
  clearArticleSummaryCache();
}

// Flashcard Sets
const FLASHCARD_LIST_COLUMNS = "id,title,created_at,updated_at,published,category,slug"; // flashcard_sets has no meta_title, meta_description or og_image_url columns: asking for them failed the whole query

export async function getFlashcardSets(): Promise<FlashcardSet[]> {
  const { data, error } = await supabase
    .from("flashcard_sets")
    .select(FLASHCARD_LIST_COLUMNS)
    .eq("published", true)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data || []) as unknown as FlashcardSet[];
}

const FLASHCARD_DETAIL_COLUMNS = "id,title,cards,created_at,updated_at,published,original_notes,category,is_raw,slug,source_reference,source_type,owner_id";

export async function getPublishedFlashcardSets(): Promise<FlashcardSet[]> {
  const { data, error } = await supabase
    .from("flashcard_sets")
    .select(FLASHCARD_DETAIL_COLUMNS)
    .eq("published", true)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data || []) as unknown as FlashcardSet[];
}

export async function getFlashcardSetById(id: string): Promise<FlashcardSet | null> {
  const { data, error } = await supabase
    .from("flashcard_sets")
    .select(FLASHCARD_DETAIL_COLUMNS)
    .eq("id", id)
    .eq("published", true)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as FlashcardSet | null;
}

async function mergeFlashcardVersions(seed: FlashcardSet): Promise<FlashcardSet> {
  let query = supabase
    .from("flashcard_sets")
    .select(FLASHCARD_DETAIL_COLUMNS)
    .eq("published", true)
    .is("deleted_at", null)
    .ilike("title", seed.title)
    .ilike("category", seed.category);
  query = seed.owner_id ? query.eq("owner_id", seed.owner_id) : query.is("owner_id", null);
  query = seed.source_type ? query.eq("source_type", seed.source_type) : query.is("source_type", null);
  const { data, error } = await query.order("created_at", { ascending: true }).limit(100);
  if (error) throw error;
  const rows = (data || []) as unknown as FlashcardSet[];
  if (rows.length < 2) return seed;

  const seen = new Set<string>();
  const cards: FlashcardSet["cards"] = [];
  for (const row of rows) {
    for (const card of Array.isArray(row.cards) ? row.cards : []) {
      const question = String(card?.question || "").replace(/\s+/g, " ").trim();
      const answer = String(card?.answer || "").replace(/\s+/g, " ").trim();
      if (!question || !answer) continue;
      const key = `${question.toLowerCase()}|${answer.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      cards.push(card);
    }
  }
  const canonical = rows[0];
  return {
    ...canonical,
    slug: canonical.slug || seed.slug,
    cards,
    updated_at: rows.reduce((latest, row) => (row.updated_at || row.created_at) > latest ? (row.updated_at || row.created_at) : latest, canonical.updated_at || canonical.created_at),
  };
}

export async function getFlashcardSetBySlugOrId(param: string): Promise<FlashcardSet | null> {
  const v = decodeURIComponent(String(param || "")).trim();
  if (!v) return null;
  const id = extractIdFromParam(v);
  if (id) {
    const row = await getFlashcardSetById(id);
    return row ? mergeFlashcardVersions(row) : null;
  }
  const { data } = await supabase
    .from("flashcard_sets")
    .select(FLASHCARD_DETAIL_COLUMNS)
    .eq("slug", v)
    .eq("published", true)
    .is("deleted_at", null)
    .maybeSingle();
  if (data) return mergeFlashcardVersions(data as unknown as FlashcardSet);
  const titlePart = v.replace(/-[0-9a-f]{6,12}$/i, "").replace(/-+/g, "-");
  const { data: list } = await supabase
    .from("flashcard_sets")
    .select(FLASHCARD_DETAIL_COLUMNS)
    .or(`slug.ilike.${titlePart}%,slug.ilike.%${titlePart}%`)
    .eq("published", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(20);
  const seed = (list || []).find((row: any) => String(row.slug || "").toLowerCase().startsWith(titlePart.toLowerCase()));
  return seed ? mergeFlashcardVersions(seed as unknown as FlashcardSet) : null;
}

export async function saveFlashcardSet(set: Omit<FlashcardSet, "id"> & { id?: string }): Promise<FlashcardSet> {
  const payload = {
    title: set.title,
    cards: set.cards as any,
    published: set.published,
    original_notes: set.original_notes,
    category: set.category,
    is_raw: set.is_raw ?? false,
    slug: (set.slug && set.slug.trim()) || slugifyTitle(set.title) || null,
    ...(set.unit_id !== undefined ? { unit_id: set.unit_id || null } : {}),
  };

  if (set.id) {
    const { data, error } = await supabase
      .from("flashcard_sets")
      .update(payload)
      .eq("id", set.id)
      .select()
      .single();
    if (error) throw error;
    return data as unknown as FlashcardSet;
  } else {
    const { data, error } = await supabase
      .from("flashcard_sets")
      .insert(payload)
      .select()
      .single();
    if (error) throw error;
    return data as unknown as FlashcardSet;
  }
}

export async function deleteFlashcardSet(id: string) {
  const { error } = await supabase.from("flashcard_sets").update({ deleted_at: new Date().toISOString() } as any).eq("id", id);
  if (error) throw error;
}

// MCQ Sets
const MCQ_LIST_COLUMNS = "id,title,slug,category,created_at,updated_at,published,meta_title,meta_description,og_image_url,featured_image,content_type,exam_year,unit";

export async function getMcqSets(): Promise<McqSet[]> {
  const { data, error } = await supabase
    .from("mcq_sets")
    .select(MCQ_LIST_COLUMNS)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return ((data || []) as unknown as McqSet[]).filter(isPublicMcqSet);
}

export async function saveMcqSet(set: Omit<McqSet, "id"> & { id?: string }): Promise<McqSet> {
  const balancedQuestions = normalizeMcqQuestions((set.questions || []) as any[]);
  const cat = set.category ? set.category.replace(/^Year\s*\d+:\s*/i, "").trim() : "";
  const qCount = balancedQuestions.length;
  const firstQ = stripRichText(((balancedQuestions[0] as any)?.question) || "", 90);
  const autoMetaTitle = (set.meta_title?.trim() || set.title || "MCQ Practice").slice(0, 60);
  const autoMetaDesc = (
    set.meta_description?.trim() ||
    `${qCount} clinical MCQs${cat ? " in " + cat : ""}. ${firstQ}`
  ).slice(0, 155);
  const defaultMcqThumb = `${SITE_URL}/og-default.png`;
  const payload = {
    title: set.title,
    questions: balancedQuestions as any,
    published: set.published,
    original_notes: set.original_notes,
    category: set.category,
    access_password: set.access_password || "",
    is_raw: set.is_raw ?? false,
    slug: (set.slug && set.slug.trim()) || slugifyTitle(set.title) || null,
    meta_title: autoMetaTitle,
    meta_description: autoMetaDesc,
    og_image_url: set.og_image_url?.trim() || set.featured_image?.trim() || defaultMcqThumb,
  } as any;
  if (set.publication_destinations !== undefined) payload.publication_destinations = set.publication_destinations;
  if (set.countdown !== undefined) payload.countdown = set.countdown;
  if (set.html_embed !== undefined) payload.html_embed = set.html_embed;
  if (set.password_protected !== undefined) payload.password_protected = set.password_protected;
  if (set.scheduled_at !== undefined) payload.scheduled_at = set.scheduled_at;
  payload.tags = autoTagsFromText([set.title, set.category, set.original_notes, JSON.stringify(set.questions || [])], set.tags);
  if (set.featured_image !== undefined) payload.featured_image = set.featured_image;
  if (set.reading_time_minutes !== undefined) payload.reading_time_minutes = set.reading_time_minutes;
  if (set.toc_enabled !== undefined) payload.toc_enabled = set.toc_enabled;
  if (set.comments_enabled !== undefined) payload.comments_enabled = set.comments_enabled;
  payload.university = set.university || "Mount Kenya University";
  payload.school = set.school || "School of Medicine";
  if (set.lecturer !== undefined) payload.lecturer = set.lecturer || null;
  if (set.exam_type !== undefined) payload.exam_type = set.exam_type || null;
  if (set.exam_year !== undefined) payload.exam_year = set.exam_year || null;
  if (set.unit !== undefined) payload.unit = set.unit || null;
  if (set.unit_id !== undefined) payload.unit_id = set.unit_id || null;
  if (set.semester_number !== undefined) payload.semester_number = set.semester_number || null;
  if (set.source_type !== undefined) payload.source_type = set.source_type || null;
  if (set.source_reference !== undefined) payload.source_reference = set.source_reference || null;

  if (set.id) {
    const { data, error } = await supabase
      .from("mcq_sets")
      .update(payload)
      .eq("id", set.id)
      .select()
      .single();
    if (error) throw error;
    return data as unknown as McqSet;
  } else {
    const { data, error } = await supabase
      .from("mcq_sets")
      .insert(payload)
      .select()
      .single();
    if (error) throw error;
    return data as unknown as McqSet;
  }
}

export async function deleteMcqSet(id: string) {
  const { error } = await supabase.from("mcq_sets").update({ deleted_at: new Date().toISOString() } as any).eq("id", id);
  if (error) throw error;
}

// Related content by category
export async function getRelatedContent(category: string, excludeArticleId?: string) {
  const [{ data: articles }, { data: flashcards }, { data: mcqs }, { data: essays }] = await Promise.all([
    supabase.from("articles").select("id, title, category, meta_description, og_image_url, slug, updated_at, created_at").eq("published", true).eq("category", category).is("deleted_at", null).order("updated_at", { ascending: false }).limit(8),
    supabase.from("flashcard_sets").select("id, title, category, slug").eq("published", true).eq("category", category).limit(8),
    supabase.from("mcq_sets").select("id, title, category, slug").eq("published", true).eq("category", category).is("deleted_at", null).limit(8),
    excludeArticleId
      ? supabase
          .from("essays")
          .select("id, title, short_answer_questions, long_answer_questions")
          .eq("published", true)
          .is("deleted_at", null)
          .eq("article_id", excludeArticleId)
      : Promise.resolve({ data: [] as any[] }),
  ]);
  // the list above does not carry the questions themselves, so the counts come from the cached catalogue (it used to show "0 Qs" for every bank)
  let counts = new Map<string, number>();
  if ((mcqs || []).length) {
    const cat = await (supabase as any).rpc("exam_catalog", undefined, { get: true });
    if (!cat.error && Array.isArray(cat.data)) counts = new Map((cat.data as { id: string; question_count: number }[]).map((r) => [r.id, r.question_count]));
  }
  return {
    articles: (articles || []).filter((a: any) => a.id !== excludeArticleId && isPublicStudyArticle(a)),
    flashcards: flashcards || [],
    mcqs: dedupeResourceSummaries((mcqs || []).filter(isPublicMcqSet)).map((m: any) => ({ ...m, question_count: counts.get(m.id) ?? 0 })),
    essays: (essays || []).filter(hasEssayContent),
  };
}

type CategoryCounts = { name: string; articles: number; flashcards: number; mcqs: number };
let categoryCountsCache: { data: CategoryCounts[]; expiresAt: number } | null = null;
let categoryCountsRequest: Promise<CategoryCounts[]> | null = null;

export async function getAllCategories(): Promise<CategoryCounts[]> {
  if (categoryCountsCache && categoryCountsCache.expiresAt > Date.now()) return categoryCountsCache.data;
  if (categoryCountsRequest) return categoryCountsRequest;
  const request = (async (): Promise<CategoryCounts[]> => {
      // Aggregate in the database — the browser used to download every published
      // row's category just to count them, which dominated homepage load time.
      const direct = await siteRpc<any>("category_counts");
      if (direct && direct.length) {
        return direct.map((r) => ({ name: r.name as string, articles: Number(r.articles) || 0, flashcards: Number(r.flashcards) || 0, mcqs: Number(r.mcqs) || 0 }));
      }
      const rpc = await withTimeout(
        (supabase as any).rpc("category_counts"),
        2500,
        { data: null, error: new Error("Category-count RPC timed out") } as any,
      );
      if (rpc.error && (Number((rpc.error as any).status) === 402 || /quota|rate limit|timed out|timeout/i.test(String((rpc.error as any).message || "")))) {
        throw rpc.error;
      }
      if (!rpc.error && Array.isArray(rpc.data)) {
        return (rpc.data as any[]).map((r) => ({
          name: r.name as string,
          articles: Number(r.articles) || 0,
          flashcards: Number(r.flashcards) || 0,
          mcqs: Number(r.mcqs) || 0,
        }));
      }
      const [articleResult, flashcardResult, mcqResult] = await Promise.all([
        withTimeout(supabase.from("articles").select("category, updated_at, created_at").eq("published", true), 2500,
          { data: null, error: new Error("Article category query timed out") } as any),
        withTimeout(supabase.from("flashcard_sets").select("category, updated_at, created_at").eq("published", true), 2500,
          { data: null, error: new Error("Flashcard category query timed out") } as any),
        withTimeout(supabase.from("mcq_sets").select("category, updated_at, created_at").eq("published", true), 2500,
          { data: null, error: new Error("MCQ category query timed out") } as any),
      ]);
      const failed = [articleResult, flashcardResult, mcqResult].find((result) => result.error);
      if (failed?.error) throw failed.error;
      const articles = articleResult.data || [];
      const flashcards = flashcardResult.data || [];
      const mcqs = mcqResult.data || [];
    
      const cats: Record<string, { articles: number; flashcards: number; mcqs: number; latest: number }> = {};
      const bump = (c: string, key: "articles" | "flashcards" | "mcqs", ts: string | null | undefined) => {
        if (!cats[c]) cats[c] = { articles: 0, flashcards: 0, mcqs: 0, latest: 0 };
        cats[c][key]++;
        const t = ts ? new Date(ts).getTime() : 0;
        if (t > cats[c].latest) cats[c].latest = t;
      };
      (articles || []).forEach((a: any) => bump(a.category || "Uncategorized", "articles", a.updated_at || a.created_at));
      (flashcards || []).forEach((f: any) => bump(f.category || "Uncategorized", "flashcards", f.updated_at || f.created_at));
      (mcqs || []).forEach((m: any) => bump(m.category || "Uncategorized", "mcqs", m.updated_at || m.created_at));
    
      return Object.entries(cats)
        .filter(([name]) => name !== "Uncategorized")
        .map(([name, c]) => ({ name, articles: c.articles, flashcards: c.flashcards, mcqs: c.mcqs }))
        .sort((a, b) => (cats[b.name].latest - cats[a.name].latest) || a.name.localeCompare(b.name));
  })();
  categoryCountsRequest = request;
  try {
    const data = await request;
    categoryCountsCache = { data, expiresAt: Date.now() + 10 * 60 * 1000 };
    return data;
  } finally {
    if (categoryCountsRequest === request) categoryCountsRequest = null;
  }
}

export async function getCategories(): Promise<{ name: string; count: number }[]> {
  const { data } = await supabase
    .from("articles")
    .select("category")
    .eq("published", true);
  const counts: Record<string, number> = {};
  (data || []).forEach((a: any) => {
    const cat = a.category || "Uncategorized";
    counts[cat] = (counts[cat] || 0) + 1;
  });
  return Object.entries(counts).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

export async function getArticleCategories(): Promise<ArticleCategory[]> {
  const { data, error } = await (supabase as any)
    .from("article_categories")
    .select("id,name,created_at")
    .order("name", { ascending: true })
    .limit(20);
  if (error) throw error;
  return (data || []) as unknown as ArticleCategory[];
}

export async function saveArticleCategory(input: string | { name?: string }): Promise<ArticleCategory> {
  const raw = typeof input === "string" ? input : (input?.name ?? "");
  const name = String(raw).trim();
  if (!name) throw new Error("Category name required");
  const { data, error } = await (supabase as any)
    .from("article_categories")
    .insert({ name })
    .select()
    .single();
  if (error) throw error;
  return data as unknown as ArticleCategory;
}

export async function deleteArticleCategory(id: string) {
  const { error } = await (supabase as any).from("article_categories").delete().eq("id", id);
  if (error) throw error;
}

const SETTINGS_CACHE_TTL_MS = 5 * 60_000;
const settingsCache = new Map<string, { value: string; expiresAt: number }>();
const settingsInflight = new Map<string, Promise<string>>();

export async function getSetting(key: string): Promise<string> {
  const cached = settingsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const pending = settingsInflight.get(key);
  if (pending) return pending;

  const request = (async () => {
    const read = () => supabase.from("app_settings").select("value").eq("key", key).maybeSingle();
    let result = await read();
    const status = Number((result.error as any)?.status || (result.error as any)?.code);
    if (result.error && [502, 503, 504].includes(status)) {
      await new Promise((resolve) => setTimeout(resolve, 450));
      result = await read();
    }
    if (result.error) {
      const stale = settingsCache.get(key);
      console.warn(`Setting "${key}" could not be refreshed (HTTP ${status || "network"}); ${stale ? "using the last known value" : "will retry on the next read"}.`);
      return stale?.value || "";
    }
    const value = result.data?.value || "";
    settingsCache.set(key, { value, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS });
    return value;
  })();
  settingsInflight.set(key, request);
  try { return await request; }
  finally { if (settingsInflight.get(key) === request) settingsInflight.delete(key); }
}

export async function saveSetting(key: string, value: string): Promise<void> {
  const normalized = value.trim();
  settingsCache.delete(key);
  settingsInflight.delete(key);
  const { data: existing, error: existingError } = await supabase
    .from("app_settings")
    .select("id")
    .eq("key", key)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) {
    const { error } = await supabase.from("app_settings").update({ value: normalized }).eq("key", key);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("app_settings").insert({ key, value: normalized });
    if (error) throw error;
  }
}
