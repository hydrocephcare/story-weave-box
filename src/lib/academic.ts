import { supabase } from "@/integrations/supabase/client";
import { dedupeResourceSummaries, isPublicMcqSet, isPublicStudyTitle } from "@/lib/content-policy";
import { buildMcqPath, buildBlogPath, buildFlashcardPath } from "@/lib/store";
import { resourceBelongsToAcademicUnit } from "@/lib/resource-unit";

export type ResourceType = "article" | "mcq" | "flashcard" | "exam" | "paper" | "story" | "essay";

export const CONTENT_TYPES = [
  "Notes",
  "CAT",
  "Past Paper",
  "MCQ Bank",
  "MCQ Paper",
  "End-semester Exam",
  "Course Outline",
  "Revision Guide",
  "Flashcards",
  "SAQ Practice",
  "LAQ Practice",
  "Timed Exam",
  "Clinical Story",
] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export interface AcademicYear {
  id: string;
  year_number: number;
  title: string;
  description: string | null;
  published: boolean;
}

export interface Unit {
  id: string;
  academic_year_id: string;
  semester_id: string | null;
  name: string;
  slug: string;
  short_name: string | null;
  course_code: string | null;
  description: string | null;
  learning_objectives: string | null;
  exam_information: string | null;
  legacy_category: string | null;
  display_order: number;
  published: boolean;
  icon: string | null;
  color: string | null;
}

export interface SyllabusTopic {
  id: string;
  unit_id: string;
  parent_topic_id: string | null;
  title: string;
  description: string | null;
  learning_objectives: string | null;
  display_order: number;
  importance: string;
}

export interface UnitResource {
  id: string;
  title: string;
  slug: string | null;
  category: string;
  unit_id?: string | null;
  content_type: string | null;
  created_at: string;
  updated_at: string | null;
  featured_image?: string | null;
  og_image_url?: string | null;
  owner_id?: string | null;
  source_type?: string | null;
  verification_status?: string | null;
  completeness_status?: string | null;
  exam_year?: string | null;
  exam_type?: string | null;
  semester_number?: number | null;
  exam_date?: string | null;
  short_answer_questions?: unknown[] | null;
  long_answer_questions?: unknown[] | null;
  content_kind?: string | null;
  unit?: string | null;
  academic_year?: number | null;
  kind: ResourceType;
}

const cache = new Map<string, { at: number; value: unknown }>();
const pending = new Map<string, Promise<unknown>>();
// A failed load must not be remembered: callers get an empty list this time and
// the next call asks the database again.
class LoadFailed extends Error {}
const TTL = 5 * 60 * 1000;

async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  // callers that ask at the same moment share one request
  const going = pending.get(key);
  if (going) return going as Promise<T>;
  const load = fn().then((value) => { cache.set(key, { at: Date.now(), value }); return value; }).finally(() => pending.delete(key));
  pending.set(key, load);
  return load;
}

const emptyIfFailed = <T>(load: Promise<T[]>): Promise<T[]> =>
  load.catch((error) => {
    if (error instanceof LoadFailed) return [];
    throw error;
  });

export function clearAcademicCache() {
  cache.clear();
  pending.clear();
  allUnits = null;
}

export async function getAcademicYears(): Promise<AcademicYear[]> {
  return emptyIfFailed(cached("years", async () => {
    const { data, error } = await supabase
      .from("academic_years")
      .select("id, year_number, title, description, published")
      .order("display_order");
    if (error) throw new LoadFailed();
    return (data as AcademicYear[]) || [];
  }));
}

export interface Semester {
  id: string;
  academic_year_id: string;
  semester_number: number;
  title: string;
  description: string | null;
}

export async function getSemestersForYear(yearNumber: number): Promise<Semester[]> {
  return emptyIfFailed(cached(`semesters:${yearNumber}`, async () => {
    const years = await getAcademicYears();
    const year = years.find((y) => y.year_number === yearNumber);
    if (!year) return [];
    const { data, error } = await supabase
      .from("semesters")
      .select("id,academic_year_id,semester_number,title,description")
      .eq("academic_year_id", year.id)
      .order("semester_number");
    if (error) throw new LoadFailed();
    return (data as Semester[]) || [];
  }));
}

export async function getUnitsForYearSemester(yearNumber: number, semesterNumber: number): Promise<Unit[]> {
  const [units, semesters] = await Promise.all([
    getUnitsForYear(yearNumber),
    getSemestersForYear(yearNumber),
  ]);
  const semester = semesters.find((s) => s.semester_number === semesterNumber);
  if (!semester) return [];
  return units.filter((u) => u.semester_id === semester.id);
}

// Every year's units come from one request, shared by callers that ask together.
let allUnits: { at: number; load: Promise<Unit[]> } | null = null;

function getAllUnits(): Promise<Unit[]> {
  if (allUnits && Date.now() - allUnits.at < TTL) return allUnits.load;
  const load = (async () => {
    const { data, error } = await supabase
      .from("units")
      .select("id,academic_year_id,semester_id,name,slug,short_name,course_code,description,learning_objectives,exam_information,legacy_category,display_order,published,icon,color")
      .order("display_order")
      .order("name");
    if (error) throw new LoadFailed();
    // "Reference" is a shelf for loose files, not something a student is taught
    return ((data as Unit[]) || []).filter((u) => !/^reference$/i.test(u.name.trim()));
  })();
  const entry = { at: Date.now(), load };
  allUnits = entry;
  load.catch(() => {
    if (allUnits === entry) allUnits = null;
  });
  return load;
}

export async function getUnitsForYear(yearNumber: number): Promise<Unit[]> {
  const [years, units] = await Promise.all([getAcademicYears(), emptyIfFailed(getAllUnits())]);
  const year = years.find((y) => y.year_number === yearNumber);
  return year ? units.filter((u) => u.academic_year_id === year.id) : [];
}

export async function getUnitBySlug(yearNumber: number, slug: string): Promise<Unit | null> {
  const units = await getUnitsForYear(yearNumber);
  return units.find((u) => u.slug === slug) || null;
}

export interface ResolvedRevisionTopic {
  topicId: string | null;
  unitId: string | null;
  canonicalTerm: string;
  matchType: "syllabus_title" | "medical_concept" | "medical_concept_alias" | "approved_alias";
}

/**
 * Resolve a deep-linked search term only through exact, approved curriculum
 * mappings. This deliberately does not fuzzy-match broad topic-page categories.
 */
export async function resolveRevisionTopic(term: string): Promise<ResolvedRevisionTopic | null> {
  const query = term.trim().replace(/\s+/g, " ");
  if (!query || query.length > 160) return null;

  const { data: directTopics } = await supabase
    .from("syllabus_topics")
    .select("id, unit_id, title")
    .ilike("title", query)
    .eq("published", true)
    .limit(3);

  if (directTopics?.length === 1) {
    const topic = directTopics[0];
    return { topicId: topic.id, unitId: topic.unit_id, canonicalTerm: topic.title, matchType: "syllabus_title" };
  }
  if (directTopics && directTopics.length > 1) return null;

  // Prefer an approved canonical medical concept when one has been curated.
  const { data: concepts } = await supabase
    .from("medical_concepts")
    .select("id, canonical_term, preferred_topic_id, unit_id")
    .eq("enabled", true)
    .eq("approved", true)
    .ilike("canonical_term", query)
    .limit(3);

  if (concepts?.length === 1) {
    const concept = concepts[0];
    if (concept.preferred_topic_id || concept.unit_id) return {
      topicId: concept.preferred_topic_id || null,
      unitId: concept.unit_id || null,
      canonicalTerm: concept.canonical_term,
      matchType: "medical_concept",
    };
  }
  if (concepts && concepts.length > 1) return null;

  const { data: conceptAliases } = await supabase
    .from("medical_concept_aliases")
    .select("concept_id")
    .eq("approved", true)
    .ilike("alias", query)
    .limit(5);

  const conceptIds = [...new Set((conceptAliases || []).map((row) => row.concept_id))];
  if (conceptIds.length) {
    const { data: aliasConcepts } = await supabase
      .from("medical_concepts")
      .select("id, canonical_term, preferred_topic_id, unit_id")
      .in("id", conceptIds)
      .eq("enabled", true)
      .eq("approved", true)
      .limit(5);
    if (aliasConcepts?.length === 1) {
      const concept = aliasConcepts[0];
      if (concept.preferred_topic_id || concept.unit_id) return {
        topicId: concept.preferred_topic_id || null,
        unitId: concept.unit_id || null,
        canonicalTerm: concept.canonical_term,
        matchType: "medical_concept_alias",
      };
    }
    if (aliasConcepts && aliasConcepts.length > 1) return null;
  }

  const { data: aliases } = await supabase
    .from("search_aliases")
    .select("canonical_term, topic_id, unit_id, priority")
    .eq("approved", true)
    .ilike("alias", query)
    .order("priority", { ascending: false })
    .limit(5);

  if (!aliases?.length) return null;
  const destinations = new Map<string, typeof aliases[number]>();
  for (const alias of aliases) {
    const key = alias.topic_id || alias.unit_id || "";
    if (key && !destinations.has(key)) destinations.set(key, alias);
  }
  if (destinations.size !== 1) return null;

  const match = [...destinations.values()][0];
  return {
    topicId: match.topic_id || null,
    unitId: match.unit_id || null,
    canonicalTerm: match.canonical_term,
    matchType: "approved_alias",
  };
}

export function unitPath(yearNumber: number, slug: string) {
  return `/year/${yearNumber}/unit/${slug}`;
}

export async function getTopicsForUnit(unitId: string): Promise<SyllabusTopic[]> {
  const { data } = await supabase
    .from("syllabus_topics")
    .select("id,unit_id,parent_topic_id,title,description,learning_objectives,display_order,importance")
    .eq("unit_id", unitId)
    .order("display_order");
  return (data as SyllabusTopic[]) || [];
}

/** Parse a legacy year-prefixed category without guessing from unrelated text. */
export function yearFromLegacyCategory(category: string | null | undefined): number | null {
  return Number(/^Year\s*([1-6])\s*:/i.exec(category || "")?.[1]) || null;
}

/** Resource lists for a unit. Only summary columns are fetched. */
export async function getUnitResources(unit: Unit): Promise<UnitResource[]> {
  const category = unit.legacy_category;
  // The editor and the admin AI file General Surgery under the shorter "Year 4: Surgery";
  // match it too so anything created there shows on the unit page.
  const aliases: Record<string, string[]> = {
    "Year 4: General Surgery": ["Year 4: Surgery"],
    "Year 4: Pediatrics and Child Health": ["Year 4: Paediatrics"],
  };
  const cats = category ? [category, ...(aliases[category] ?? [])] : [];
  const academicYears = await getAcademicYears();
  const yearNumber = academicYears.find((y) => y.id === unit.academic_year_id)?.year_number ?? yearFromLegacyCategory(category);
  // A unit-name fallback is safe only when that exact curriculum name occurs once across all years.
  // This recovers legacy rows with unit set but no unit_id/category prefix without leaking another year's unit.
  const unitNameMatches = yearNumber
    ? await supabase.from("units").select("id").eq("name", unit.name).limit(2)
    : { data: [] as { id: string }[] };
  const allowUnitNameFallback = Boolean(unitNameMatches.data?.length === 1 && unitNameMatches.data[0].id === unit.id);
  const belongsToThisUnit = (resource: any) => Boolean(yearNumber && resourceBelongsToAcademicUnit(resource, {
    id: unit.id, name: unit.name, yearNumber, categories: cats, allowUnitNameFallback,
  }));
  // Canonical IDs and exact year-specific categories are preferred; a unique unit-name fallback
  // catches legacy articles/MCQs/full papers that have no unit_id or year-prefixed category.
  const categoryFilters = cats.map((c) => `category.eq.${c}`);
  const unitNameFilter = allowUnitNameFallback ? [`unit.eq.${unit.name}`] : [];
  const articleFilter = [`unit_id.eq.${unit.id}`, ...categoryFilters, ...unitNameFilter].join(",");
  const mcqFilter = [`unit_id.eq.${unit.id}`, ...categoryFilters, ...unitNameFilter].join(",");
  const flashcardFilter = [`unit_id.eq.${unit.id}`, ...categoryFilters].join(",");
  const paperFilters = [...categoryFilters];
  if (yearNumber) paperFilters.push(`academic_year.eq.${yearNumber}`);
  paperFilters.push(...unitNameFilter);
  const paperFilter = paperFilters.join(",");

  const [articles, mcqs, flashcards, essays, papers] = await Promise.all([
    supabase
      .from("articles")
      .select("id, title, slug, category, unit_id, content_type, content_kind, exam_type, unit, semester_number, created_at, updated_at, featured_image, og_image_url, verification_status, completeness_status, exam_year")
      .eq("published", true)
      .is("deleted_at", null)
      .or(articleFilter)
      .order("updated_at", { ascending: false })
      .limit(300),
    supabase
      .from("mcq_sets")
      .select("id, title, slug, category, unit, unit_id, content_type, exam_type, exam_year, source_type, owner_id, semester_number, created_at, updated_at, featured_image, og_image_url")
      .eq("published", true)
      .is("deleted_at", null)
      .or(mcqFilter)
      .order("updated_at", { ascending: false })
      .limit(150),
    supabase
      .from("flashcard_sets")
      .select("id, title, slug, category, unit_id, content_type, created_at, updated_at, owner_id, source_type, featured_image, og_image_url")
      .eq("published", true)
      .is("deleted_at", null)
      .or(flashcardFilter)
      .order("updated_at", { ascending: false })
      .limit(150),
    // Short-answer practice sets belong to a unit by category (they have no unit_id).
    cats.length
      ? supabase.from("essays").select("id, title, slug, category, article_id, created_at, updated_at, og_image_url, short_answer_questions, long_answer_questions").eq("published", true).is("deleted_at", null).or(cats.map((c) => `category.eq.${c}`).join(",")).order("updated_at", { ascending: false }).limit(150)
      : Promise.resolve({ data: [] as { id: string; title: string; slug: string | null; category: string; created_at: string; updated_at: string | null }[] }),
    // Complete papers live in their own table and were previously invisible on unit pages.
    paperFilter
      ? supabase.from("full_papers").select("id, title, slug, category, exam_type, exam_year, academic_year, unit, exam_date, created_at, updated_at").eq("published", true).is("deleted_at", null).or(paperFilter).order("updated_at", { ascending: false }).limit(150)
      : Promise.resolve({ data: [] as { id: string; title: string; slug: string | null; category: string | null; exam_type: string | null; exam_year: string | null; academic_year: number | null; unit: string | null; created_at: string; updated_at: string | null }[] }),
  ]);

  // Essays can be linked to their source article even when their own category is not year-prefixed.
  const articleIds = (articles.data || []).map((article) => article.id).filter(Boolean);
  const linkedEssays = articleIds.length
    ? await supabase.from("essays").select("id, title, slug, category, article_id, created_at, updated_at, og_image_url, short_answer_questions, long_answer_questions")
        .eq("published", true).is("deleted_at", null).in("article_id", articleIds)
        .order("updated_at", { ascending: false }).limit(150)
    : { data: [] as any[] };
  const articleById = new Map((articles.data || []).map((article) => [String(article.id), article]));
  const allEssays = new Map<string, any>();
  for (const essay of [...(essays.data || []), ...(linkedEssays.data || [])]) allEssays.set(String(essay.id), essay);
  const belongsToThisEssay = (essay: any) => {
    const sourceArticle = essay.article_id ? articleById.get(String(essay.article_id)) : undefined;
    return sourceArticle ? belongsToThisUnit(sourceArticle) : belongsToThisUnit(essay);
  };

  // Prefer the dedicated full-paper record if the same slug is also exposed as a blog article.
  const combined: UnitResource[] = [
    ...(articles.data || []).filter((r) => belongsToThisUnit(r) && isPublicStudyTitle(r.title)).map((r) => ({ ...r, category: r.category || category || "", kind: "article" as const })),
    ...dedupeResourceSummaries((mcqs.data || []).filter((r) => belongsToThisUnit(r) && isPublicMcqSet(r))).map((r) => ({ ...r, kind: "mcq" as const })),
    ...(flashcards.data || []).filter(belongsToThisUnit).map((r) => ({ ...r, kind: "flashcard" as const })),
    ...[...allEssays.values()].filter(belongsToThisEssay).map((r) => ({
      ...r,
      content_type: Array.isArray(r.long_answer_questions) && r.long_answer_questions.length > 0 &&
        !(Array.isArray(r.short_answer_questions) && r.short_answer_questions.length > 0) ? "LAQ Practice" : "SAQ Practice",
      kind: "essay" as const,
    })),
    ...(papers.data || []).filter(belongsToThisUnit).map((r) => ({ ...r, category: r.category || category || "", kind: "paper" as const })),
  ];
  const priority: Record<ResourceType, number> = { paper: 5, mcq: 4, essay: 3, flashcard: 2, article: 1, exam: 1, story: 1 };
  const bySlug = new Map<string, UnitResource>();
  const byId = new Map<string, UnitResource>();
  const updatedAt = (r: UnitResource) => new Date(r.updated_at || r.created_at).getTime() || 0;
  for (const resource of combined) {
    const key = resource.slug?.trim().toLowerCase();
    const existing = key ? bySlug.get(key) : byId.get(resource.id);
    if (!existing || priority[resource.kind] > priority[existing.kind] ||
      (priority[resource.kind] === priority[existing.kind] && updatedAt(resource) > updatedAt(existing))) {
      if (key) bySlug.set(key, resource);
      else byId.set(resource.id, resource);
    }
  }

  const rows = [...bySlug.values(), ...byId.values()];
  const normalise = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();
  const slugifyTitle = (value: string) => value.toLowerCase().trim().replace(/&/g, " and ")
    .replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");

  // EssayStudy already combines every published essay record with the same
  // cleaned title into one question page. Present that merged page once here.
  // FlashcardStudy and the MCQ practice reader combine same-title, same-unit/source versions.
  const mergedViews = new Map<string, UnitResource>();
  const keepSeparate: UnitResource[] = [];
  for (const resource of rows) {
    if (resource.kind !== "essay" && resource.kind !== "flashcard" && resource.kind !== "mcq") {
      keepSeparate.push(resource);
      continue;
    }
    const key = `${resource.kind}:${normalise(resource.category)}:${normalise(resource.title)}:${resource.kind === "essay" ? "" : `${resource.owner_id || "public"}:${resource.source_type || "default"}:${resource.kind === "mcq" ? resource.exam_year || "undated" : ""}`}`;
    const existing = mergedViews.get(key);
    if (!existing) {
      mergedViews.set(key, resource.kind === "essay" ? { ...resource, slug: slugifyTitle(resource.title) } : resource);
      continue;
    }
    const canonical = new Date(resource.created_at).getTime() < new Date(existing.created_at).getTime() ? resource : existing;
    mergedViews.set(key, {
      ...canonical,
      slug: resource.kind === "essay" ? slugifyTitle(resource.title) : canonical.slug,
      updated_at: updatedAt(resource) > updatedAt(existing) ? (resource.updated_at || resource.created_at) : (existing.updated_at || existing.created_at),
    });
  }
  return [...keepSeparate, ...mergedViews.values()].sort((a, b) => updatedAt(b) - updatedAt(a));
}

export function resourcePath(r: UnitResource): string {
  // MCQ sets always open in the self-paced practice reader. Timed mode is an explicit action in the Exam Center.
  if (r.kind === "mcq") return buildMcqPath(r);
  if (r.kind === "flashcard") return buildFlashcardPath(r);
  if (r.kind === "essay") return `/essays/${r.slug || r.id}`;
  if (r.kind === "paper") return `/papers/${r.slug || r.id}`;
  return buildBlogPath(r);
}

export function classifyContentType(r: UnitResource): ContentType {
  const title = (r.title || "").toLowerCase();
  const examType = (r.exam_type || "").toLowerCase();
  const explicit = (r.content_type || "").trim();
  const contentKind = (r.content_kind || "").toLowerCase();
  // An MCQ set remains an MCQ resource even when its title or metadata mentions an exam.
  if (r.kind === "mcq") {
    if (/\bcat\b|continuous assessment/.test(examType + " " + title)) return "CAT";
    if (/mcq paper|multiple choice paper/.test(examType + " " + title)) return "MCQ Paper";
    if (r.publication_destinations?.includes("past_papers") || /past (paper|examination)|main exam/.test(examType + " " + title)) return "Past Paper";
    return "MCQ Bank";
  }
  // Keep end-semester exams distinct from historical past papers.
  if (/end of (?:the )?(?:\d+(?:st|nd|rd|th) )?semester|end semester/.test(examType + " " + title)) return "End-semester Exam";
  // Exam metadata takes precedence for full-paper records and other non-MCQ resources.
  if (/\bcat\b|continuous assessment/.test(examType)) return "CAT";
  if (/past (paper|examination)|main exam|end[- ]of[- ]year|supplementary exam/.test(examType)) return "Past Paper";
  if (/weekly/.test(examType)) return "Timed Exam";
  if (explicit === "CAT" || /continuous assessment/.test(explicit.toLowerCase())) return "CAT";
  if (explicit === "Past Paper") return "Past Paper";
  if (explicit === "MCQ Bank") return "MCQ Bank";
  if (explicit === "MCQ Paper") return "MCQ Paper";
  if (explicit === "Timed Exam") return "Timed Exam";
  if (/mcq paper|multiple choice paper/.test(examType + " " + title)) return "MCQ Paper";
  if (r.kind === "paper") return /\bcat\b|continuous assessment/.test(title) ? "CAT" : "Past Paper";
  if (/mcq|question/.test(contentKind) && !/past (paper|examination)|main exam|\bexam(?:ination)?\b/.test(title)) return "MCQ Bank";
  if (r.kind === "mcq") return /\bcat\b|continuous assessment/.test(title) ? "CAT" : "MCQ Bank";
  if (r.kind === "flashcard") return "Flashcards";
  if (r.kind === "essay") {
    if (explicit === "LAQ Practice" || (Array.isArray(r.long_answer_questions) && r.long_answer_questions.length > 0 &&
      !(Array.isArray(r.short_answer_questions) && r.short_answer_questions.length > 0))) return "LAQ Practice";
    if (explicit === "SAQ Practice" || (Array.isArray(r.short_answer_questions) && r.short_answer_questions.length > 0)) return "SAQ Practice";
    return /\bcat\b|continuous assessment/.test(title) ? "CAT" : /past paper|examination|\bexam\b/.test(title) ? "Past Paper" : "SAQ Practice";
  }
  if (explicit && explicit !== "Notes" && (CONTENT_TYPES as readonly string[]).includes(explicit)) return explicit as ContentType;
  if (/course outline/.test(title)) return "Course Outline";
  if (/\bcat\b|continuous assessment/.test(title)) return "CAT";
  if (/past (paper|examination)|main exam|end[- ]of[- ](?:the )?(?:\d+(?:st|nd|rd|th) )?semester|end[- ]of[- ]year|supplementary exam|\bexam(?:ination)?\b/.test(title)) return "Past Paper";
  if (/timed exam|weekly exam/.test(title)) return "Timed Exam";
  if (/mcq bank|question bank/.test(title)) return "MCQ Bank";
  if (/revision guide|study guide/.test(title)) return "Revision Guide";
  if (explicit === "Notes") return "Notes";
  return "Notes";
}
