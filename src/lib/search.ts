import { campusPlan } from "@/lib/campus";
import { supabase } from "@/integrations/supabase/client";
import { getAcademicYears, getUnitsForYear, type ResourceType } from "./academic";
import { buildBlogPath, buildFlashcardPath, buildMcqPath } from "./store";
import { dedupeResourceSummaries, hasStoryContent, isPublicMcqSet, isPublicStudyTitle } from "./content-policy";

/** Accepts "Year 2", "2", or 2 and returns the numeric year, or null. */
export function parseYearNumber(year: string | number | undefined): number | null {
  if (year === undefined || year === null || year === "") return null;
  const match = String(year).match(/\d+/);
  return match ? Number(match[0]) : null;
}

export interface SearchHit {
  id: string;
  title: string;
  slug: string | null;
  category: string;
  kind: ResourceType | "unit" | "topic";
  contentType: string;
  reason: string;
  updated_at?: string | null;
  exam_year?: string | null;
  href: string;
  score: number;
}

export interface SearchFilters {
  year?: string;
  unitId?: string;
  contentType?: string;
  examYear?: string;
  verifiedOnly?: boolean;
  recentOnly?: boolean;
  includeStories?: boolean;
}

/** The start of this hour: a request with the exact second in it would have a new address each time, and no copy of its answer could be used. */
const thisHour = () => `${new Date().toISOString().slice(0, 13)}:00:00.000Z`;
let aliasCache: { at: number; rows: { canonical_term: string; alias: string }[] } | null = null;

async function getAliases() {
  if (aliasCache && Date.now() - aliasCache.at < 10 * 60 * 1000) return aliasCache.rows;
  const { data } = await supabase.from("search_aliases").select("canonical_term, alias").eq("approved", true);
  if (!data) return [];
  aliasCache = { at: Date.now(), rows: (data || []) as { canonical_term: string; alias: string }[] };
  return aliasCache.rows;
}

/** Expands a query with curated medical aliases + simple spelling variants. */
export async function expandQuery(query: string): Promise<{ terms: string[]; related: string[] }> {
  const q = query.trim().toLowerCase();
  if (!q) return { terms: [], related: [] };
  // other names help, but the search never waits long for them
  const rows = await Promise.race([getAliases().catch(() => []), new Promise<{ canonical_term: string; alias: string }[]>((r) => setTimeout(() => r([]), 1500))]);
  const terms = new Set<string>([q]);
  const related = new Set<string>();

  for (const row of rows) {
    const alias = row.alias.toLowerCase();
    const canonical = row.canonical_term.toLowerCase();
    if (q === alias || q.includes(` ${alias} `) || q.startsWith(`${alias} `) || q.endsWith(` ${alias}`)) {
      terms.add(canonical);
      related.add(row.canonical_term);
    }
    if (q === canonical) {
      terms.add(alias);
      related.add(row.alias);
    }
  }

  // British/American spelling variants both ways
  const variants: [RegExp, string][] = [
    [/haem/g, "hem"], [/hem(?!p)/g, "haem"], [/oedema/g, "edema"], [/edema/g, "oedema"],
    [/oesoph/g, "esoph"], [/esoph/g, "oesoph"], [/paediatr/g, "pediatr"], [/pediatr/g, "paediatr"],
    [/gynaecol/g, "gynecol"], [/gynecol/g, "gynaecol"], [/anaem/g, "anem"], [/anem/g, "anaem"],
    [/diarrhoea/g, "diarrhea"], [/diarrhea/g, "diarrhoea"],
  ];
  for (const [re, rep] of variants) {
    if (re.test(q)) terms.add(q.replace(re, rep));
  }
  // singular/plural
  if (q.endsWith("s")) terms.add(q.slice(0, -1));
  else terms.add(`${q}s`);

  return { terms: [...terms].filter(Boolean).slice(0, 8), related: [...related].slice(0, 6) };
}

function orIlike(cols: string[], terms: string[]) {
  return terms.flatMap((t) => cols.map((c) => `${c}.ilike.%${t.replace(/[,%]/g, " ")}%`)).join(",");
}

export async function globalSearch(query: string, filters: SearchFilters = {}): Promise<{ hits: SearchHit[]; related: string[] }> {
  const { terms, related } = await expandQuery(query);
  if (!terms.length) return { hits: [], related: [] };
  const primary = terms[0];

  // Year can arrive as "Year 2", "2", or 2 — normalize once so the filter
  // reliably matches the "Year N: ..." category strings used across content.
  const yearNumber = parseYearNumber(filters.year);
  const yearLabel = yearNumber ? `Year ${yearNumber}` : null;

  // A year is a curriculum relationship, not just a category prefix. Older
  // resources may use categories such as "Paediatrics" or
  // "Obstetrics and Gynaecology" while still being assigned to a Year 4 unit.
  // Include those resources through their authoritative units.unit_id link.
  const years = await getAcademicYears();
  const yearsById = new Map<string, number>();
  const idByYear = new Map<number, string>();
  for (const y of years) { yearsById.set(y.id, y.year_number); idByYear.set(y.year_number, y.id); }
  const yearId = yearNumber ? idByYear.get(yearNumber) : undefined;
  const yearUnits = yearNumber ? await getUnitsForYear(yearNumber) : [];
  const yearUnitIds = yearUnits.map((unit) => unit.id);
  const yearScope = yearLabel
    ? [
        `category.ilike.${yearLabel}:%`,
        ...(yearUnitIds.length ? [`unit_id.in.(${yearUnitIds.join(",")})`] : []),
      ].join(",")
    : null;

  const recentSince = `${new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10)}T00:00:00.000Z`;

  let articleQ = supabase
    .from("articles")
    .select(
      "id, title, slug, category, content_type, exam_year, updated_at, meta_description, tags, verification_status, completeness_status, university, lecturer",
    )
    .eq("published", true)
    .is("deleted_at", null)
    .eq("password_protected", false)
    .or("scheduled_at.is.null,scheduled_at.lte." + thisHour())
    .or(orIlike(["title", "meta_description", "category", "unit", "university"], terms))
    .limit(40);
  if (yearScope) articleQ = articleQ.or(yearScope);
  if (filters.unitId) articleQ = articleQ.eq("unit_id", filters.unitId);
  if (filters.examYear) articleQ = articleQ.eq("exam_year", filters.examYear);
  if (filters.recentOnly) articleQ = articleQ.gte("updated_at", recentSince);

  let mcqQ = supabase
    .from("mcq_sets")
    .select("id, title, slug, category, content_type, exam_year, updated_at")
    .eq("published", true)
    .is("deleted_at", null)
    .or(orIlike(["title", "category"], terms))
    .limit(40);
  if (yearScope) mcqQ = mcqQ.or(yearScope);
  if (filters.unitId) mcqQ = mcqQ.eq("unit_id", filters.unitId);
  if (filters.examYear) mcqQ = mcqQ.eq("exam_year", filters.examYear);
  if (filters.recentOnly) mcqQ = mcqQ.gte("updated_at", recentSince);

  let flashQ = supabase
    .from("flashcard_sets")
    .select("id, title, slug, category, content_type, updated_at")
    .eq("published", true)
    .is("deleted_at", null)
    .or(orIlike(["title", "category"], terms))
    .limit(40);
  if (yearScope) flashQ = flashQ.or(yearScope);
  if (filters.unitId) flashQ = flashQ.eq("unit_id", filters.unitId);
  if (filters.recentOnly) flashQ = flashQ.gte("updated_at", recentSince);

  let unitQ = supabase
    .from("units")
    .select("id, name, slug, course_code, description, academic_year_id")
    .eq("published", true)
    .or(orIlike(["name", "course_code", "description"], terms))
    .limit(10);
  if (filters.unitId) unitQ = unitQ.eq("id", filters.unitId);
  else if (yearId) unitQ = unitQ.eq("academic_year_id", yearId);

  let topicQ = supabase
    .from("syllabus_topics")
    .select("id, title, unit_id, description")
    .eq("published", true)
    .or(orIlike(["title", "description"], terms))
    .limit(10);
  if (filters.unitId) topicQ = topicQ.eq("unit_id", filters.unitId);

  const storyQ = filters.includeStories
    ? (supabase as any)
        .from("stories")
        .select("id, title, slug, category, updated_at, content")
        .eq("published", true)
        .is("deleted_at", null)
        .eq("password_protected", false)
        .or("scheduled_at.is.null,scheduled_at.lte." + thisHour())
        .or(orIlike(["title", "category"], terms))
        .limit(10)
    : Promise.resolve({ data: [] as { id: string; title: string; slug: string | null; category: string | null; updated_at: string | null }[] });

  const [articles, mcqs, flashcards, units, topics, stories] = await Promise.all([
    articleQ, mcqQ, flashQ, unitQ, topicQ, storyQ,
  ]);

  const hits: SearchHit[] = [];
  const reasonFor = (row: Record<string, unknown>) => {
    const title = String(row.title || row.name || "").toLowerCase();
    if (title.includes(primary)) return "Matched title";
    if (String(row.course_code || "").toLowerCase().includes(primary)) return `Course code: ${row.course_code}`;
    if (String(row.category || "").toLowerCase().includes(primary)) return "Matched unit";
    if (related.length) return `Related term: ${related[0]}`;
    return "Found in content";
  };

  for (const row of articles.data || []) {
    if (!isPublicStudyTitle(row.title)) continue;
    if (filters.verifiedOnly && row.verification_status !== "verified") continue;
    if (row.completeness_status === "incomplete") continue;
    const ct = row.content_type || "Notes";
    if (filters.contentType && filters.contentType !== ct) continue;
    hits.push({
      id: row.id, title: row.title, slug: row.slug, category: row.category, kind: "article",
      contentType: ct, reason: reasonFor(row), updated_at: row.updated_at, exam_year: row.exam_year,
      href: buildBlogPath(row),
      score: row.title.toLowerCase().includes(primary) ? 100 : 60,
    });
  }
  for (const row of dedupeResourceSummaries(mcqs.data || [])) {
    if (!isPublicMcqSet(row)) continue;
    if (filters.contentType && filters.contentType !== "MCQ Bank") continue;
    hits.push({
      id: row.id, title: row.title, slug: row.slug, category: row.category, kind: "mcq",
      contentType: "MCQ Bank", reason: reasonFor(row), updated_at: row.updated_at,
      href: buildMcqPath(row), score: 70,
    });
  }
  for (const row of flashcards.data || []) {
    if (filters.contentType && filters.contentType !== "Flashcards") continue;
    hits.push({
      id: row.id, title: row.title, slug: row.slug, category: row.category, kind: "flashcard",
      contentType: "Flashcards", reason: reasonFor(row), updated_at: row.updated_at,
      href: buildFlashcardPath(row), score: 65,
    });
  }
  for (const row of campusPlan() ? units.data || [] : []) {
    const yr = row.academic_year_id ? yearsById.get(row.academic_year_id) : undefined;
    hits.push({
      id: row.id, title: row.name, slug: row.slug, category: yr ? `Year ${yr}` : "",
      kind: "unit", contentType: "Unit", reason: reasonFor(row),
      href: yr ? `/year/${yr}/unit/${row.slug}` : "/", score: 120,
    });
  }
  for (const row of topics.data || []) {
    hits.push({
      id: row.id, title: row.title, slug: null, category: "Syllabus topic", kind: "topic",
      contentType: "Syllabus Topic", reason: reasonFor(row), href: `/search?q=${encodeURIComponent(row.title)}`,
      score: 80,
    });
  }
  for (const row of stories.data || []) {
    if (!hasStoryContent(row)) continue;
    hits.push({
      id: row.id, title: row.title, slug: row.slug, category: row.category || "Stories",
      kind: "story", contentType: "Clinical Story", reason: reasonFor(row),
      href: `/stories/${row.id}`, score: 30,
    });
  }

  hits.sort((a, b) => b.score - a.score);
  void logSearch(query, hits.length);
  return { hits, related };
}

/** Search queries and clicked results are deliberately not stored for privacy. */
export async function logSearch(_query: string, _results: number, _clicked?: { type: string; id: string }) {
  // Intentionally empty: only an aggregate search count is recorded by trackEngagement.
}

export const SEARCH_GROUPS = [
  "Best Explanation",
  "Notes",
  "CAT",
  "Past Paper",
  "MCQ Bank",
  "Flashcards",
  "Timed Exam",
  "Unit",
  "Syllabus Topic",
  "Clinical Story",
] as const;

export function groupHits(hits: SearchHit[]): Record<string, SearchHit[]> {
  const groups: Record<string, SearchHit[]> = {};
  const best = hits.find((h) => h.kind === "article" && h.contentType === "Notes");
  for (const hit of hits) {
    if (best && hit === best) {
      groups["Best Explanation"] = [hit];
      continue;
    }
    const key = hit.contentType === "Revision Guide" || hit.contentType === "Course Outline" ? "Notes" : hit.contentType;
    (groups[key] ||= []).push(hit);
  }
  return groups;
}
