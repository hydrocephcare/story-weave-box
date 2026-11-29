import { supabase } from "@/integrations/supabase/client";
import { dedupeResourceSummaries, isPublicMcqSet, isPublicStudyTitle } from "@/lib/content-policy";
import { buildMcqPath, buildBlogPath, buildFlashcardPath } from "@/lib/store";

export type ResourceType = "article" | "mcq" | "flashcard" | "exam" | "story" | "essay";

export const CONTENT_TYPES = [
  "Notes",
  "CAT",
  "Past Paper",
  "MCQ Bank",
  "Course Outline",
  "Revision Guide",
  "Flashcards",
  "SAQ Practice",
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
  content_type: string | null;
  created_at: string;
  updated_at: string | null;
  verification_status?: string | null;
  completeness_status?: string | null;
  exam_year?: string | null;
  kind: ResourceType;
  /** Approved syllabus-topic links; never inferred from category similarity. */
  topic_ids?: string[];
}

const cache = new Map<string, { at: number; value: unknown }>();
const TTL = 5 * 60 * 1000;

async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const value = await fn();
  cache.set(key, { at: Date.now(), value });
  return value;
}

export function clearAcademicCache() {
  cache.clear();
}

export async function getAcademicYears(): Promise<AcademicYear[]> {
  return cached("years", async () => {
    const { data } = await supabase
      .from("academic_years")
      .select("id, year_number, title, description, published")
      .order("display_order");
    return (data as AcademicYear[]) || [];
  });
}

export interface Semester {
  id: string;
  academic_year_id: string;
  semester_number: number;
  title: string;
  description: string | null;
}

export async function getSemestersForYear(yearNumber: number): Promise<Semester[]> {
  return cached(`semesters:${yearNumber}`, async () => {
    const years = await getAcademicYears();
    const year = years.find((y) => y.year_number === yearNumber);
    if (!year) return [];
    const { data } = await supabase
      .from("semesters")
      .select("id,academic_year_id,semester_number,title,description")
      .eq("academic_year_id", year.id)
      .order("semester_number");
    return (data as Semester[]) || [];
  });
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

export async function getUnitsForYear(yearNumber: number): Promise<Unit[]> {
  return cached(`units:${yearNumber}`, async () => {
    const years = await getAcademicYears();
    const year = years.find((y) => y.year_number === yearNumber);
    if (!year) return [];
    const { data } = await supabase
      .from("units")
      .select("id,academic_year_id,semester_id,name,slug,short_name,course_code,description,learning_objectives,exam_information,legacy_category,display_order,published,icon,color")
      .eq("academic_year_id", year.id)
      .order("display_order")
      .order("name");
    return (data as Unit[]) || [];
  });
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

/** Resource lists for a unit. Only summary columns are fetched. */
export async function getUnitResources(unit: Unit): Promise<UnitResource[]> {
  const category = unit.legacy_category;
  // Preserve legacy category links while also supporting explicitly approved topic links.
  const aliases: Record<string, string[]> = {
    "Year 4: General Surgery": ["Year 4: Surgery"],
    "Year 4: Pediatrics and Child Health": ["Year 4: Paediatrics"],
  };
  const cats = category ? [category, ...(aliases[category] ?? [])] : [];
  const filter = [`unit_id.eq.${unit.id}`, ...cats.map((c) => `category.eq.${c}`)].join(",");

  const { data: unitTopics } = await supabase
    .from("syllabus_topics")
    .select("id")
    .eq("unit_id", unit.id)
    .eq("published", true);
  const topicIds = (unitTopics || []).map((topic) => topic.id);
  const { data: approvedMappings } = topicIds.length
    ? await supabase
        .from("resource_topics")
        .select("resource_type,resource_id,topic_id")
        .eq("approved", true)
        .in("topic_id", topicIds)
    : { data: [] as { resource_type: string; resource_id: string; topic_id: string }[] };

  const idsFor = (type: "article" | "mcq" | "flashcard") =>
    [...new Set((approvedMappings || []).filter((m) => m.resource_type === type).map((m) => m.resource_id))];

  const articleIds = idsFor("article");
  const mcqIds = idsFor("mcq");
  const flashcardIds = idsFor("flashcard");
  const [articles, mappedArticles, mcqs, mappedMcqs, flashcards, mappedFlashcards, essays] = await Promise.all([
    supabase.from("articles").select("id,title,slug,category,content_type,created_at,updated_at,verification_status,completeness_status,exam_year")
      .eq("published", true).is("deleted_at", null).or(filter).order("created_at", { ascending: false }).limit(200),
    articleIds.length ? supabase.from("articles").select("id,title,slug,category,content_type,created_at,updated_at,verification_status,completeness_status,exam_year")
      .eq("published", true).is("deleted_at", null).in("id", articleIds) : Promise.resolve({ data: [] as never[] }),
    supabase.from("mcq_sets").select("id,title,slug,category,content_type,created_at,updated_at")
      .eq("published", true).is("deleted_at", null).or(filter).order("created_at", { ascending: false }).limit(100),
    mcqIds.length ? supabase.from("mcq_sets").select("id,title,slug,category,content_type,created_at,updated_at")
      .eq("published", true).is("deleted_at", null).in("id", mcqIds) : Promise.resolve({ data: [] as never[] }),
    supabase.from("flashcard_sets").select("id,title,slug,category,content_type,created_at,updated_at")
      .eq("published", true).is("deleted_at", null).or(filter).order("created_at", { ascending: false }).limit(100),
    flashcardIds.length ? supabase.from("flashcard_sets").select("id,title,slug,category,content_type,created_at,updated_at")
      .eq("published", true).is("deleted_at", null).in("id", flashcardIds) : Promise.resolve({ data: [] as never[] }),
    // Short-answer practice sets remain category-linked; no resource_topics mapping is assumed for essays.
    cats.length
      ? supabase.from("essays").select("id,title,slug,category,created_at,updated_at").eq("published", true).is("deleted_at", null).or(cats.map((c) => `category.eq.${c}`).join(",")).order("created_at", { ascending: false }).limit(100)
      : Promise.resolve({ data: [] as { id: string; title: string; slug: string | null; category: string; created_at: string; updated_at: string | null }[] }),
  ]);

  const topicIdsFor = (type: "article" | "mcq" | "flashcard", id: string) =>
    [...new Set((approvedMappings || []).filter((m) => m.resource_type === type && m.resource_id === id).map((m) => m.topic_id))];
  const mergeRows = <T extends { id: string }>(base: T[], mapped: T[]) =>
    [...new Map([...base, ...mapped].map((row) => [row.id, row])).values()];

  return [
    ...mergeRows(articles.data || [], mappedArticles.data || []).filter((r) => isPublicStudyTitle(r.title))
      .map((r) => ({ ...r, kind: "article" as const, topic_ids: topicIdsFor("article", r.id) })),
    ...dedupeResourceSummaries(mergeRows(mcqs.data || [], mappedMcqs.data || []).filter(isPublicMcqSet))
      .map((r) => ({ ...r, kind: "mcq" as const, topic_ids: topicIdsFor("mcq", r.id) })),
    ...mergeRows(flashcards.data || [], mappedFlashcards.data || [])
      .map((r) => ({ ...r, kind: "flashcard" as const, topic_ids: topicIdsFor("flashcard", r.id) })),
    ...(essays.data || []).map((r) => ({ ...r, content_type: "SAQ Practice", kind: "essay" as const })),
  ];
}

export function resourcePath(r: UnitResource): string {
  // MCQ sets power the timed exam flow directly (see ExamStart.tsx, which
  // resolves this same slug-or-id against the mcq_sets table) -- link there
  // instead of a fuzzy title search on the blog.
  if (r.kind === "mcq") return buildMcqPath(r);
  if (r.kind === "flashcard") return buildFlashcardPath(r);
  if (r.kind === "essay") return `/essays/${r.slug || r.id}`;
  return buildBlogPath(r);
}

export function classifyContentType(r: UnitResource): ContentType {
  if (r.content_type && (CONTENT_TYPES as readonly string[]).includes(r.content_type)) {
    return r.content_type as ContentType;
  }
  if (r.kind === "mcq") return "MCQ Bank";
  if (r.kind === "flashcard") return "Flashcards";
  const t = r.title.toLowerCase();
  if (/course outline/.test(t)) return "Course Outline";
  if (/\bcat\b|continuous assessment/.test(t)) return "CAT";
  if (/past paper|end of year|eoy|mid semester|exam 20/.test(t)) return "Past Paper";
  if (/revision guide|study guide/.test(t)) return "Revision Guide";
  return "Notes";
}
