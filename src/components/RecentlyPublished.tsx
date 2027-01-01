import { forReader } from "@/lib/campus";
import { isPublicMcqSet } from "@/lib/content-policy";
import { supabase } from "@/integrations/supabase/client";
import { buildBlogPath, buildMcqPath, getCategoryDisplayName, getYearFromCategory } from "@/lib/store";
import { buildStoryPath } from "@/lib/seo";
import { STATIC_NOTES } from "@/data/staticNotes";
import { looksLikeScan } from "@/lib/blogImage";
import { getUnitsForYear } from "@/lib/academic";
import { withTimeout } from "@/lib/withTimeout";
import { siteRows } from "@/lib/site-data";
import { tidyTitle } from "@/lib/examMeta";
import { cleanTopicTitle } from "../../supabase/functions/_shared/topicTitle.js";
import { kindFrom, type ResourceKind } from "@/lib/resource-kind";
export type { ResourceKind } from "@/lib/resource-kind";

export interface ResourceRow {
  key: string; title: string; to: string; kind: ResourceKind; year: number | null; unit: string;
  at: number; image: string | null; description?: string | null; semester: number | null; mergeKey?: string;
}
const timestamp = (...values: (string | null | undefined)[]) => {
  for (const value of values) { const n = value ? Date.parse(value) : 0; if (Number.isFinite(n) && n > 0) return n; }
  return 0;
};
const yearNumber = (category?: string | null, academicYear?: number | null) => {
  if (academicYear && academicYear >= 1 && academicYear <= 6) return academicYear;
  const y = getYearFromCategory(category || "");
  return y ? Number(y.slice(5)) : null;
};
const cleanImage = (title: string, ...values: (string | null | undefined)[]) => {
  if (/past paper|\bexam(?:ination)?\b|\bcat\b|\bmcqs?\b|\bsaqs?\b|question bank/i.test(title)) return null;
  return values.find((v) => typeof v === "string" && /^https?:\/\//i.test(v.trim()) && !looksLikeScan(v))?.trim() || null;
};
const semesterFromDate = (value?: string | null): number | null => {
  if (!value) return null;
  const month = new Date(value).getMonth() + 1;
  return month >= 9 ? 1 : month <= 4 ? 2 : 3;
};
const safeRows = async (table: string, columns: string, order = "created_at") => {
  try {
    let query = (supabase as any).from(table).select(columns).eq("published", true).is("deleted_at", null);
    if (order === "updated_at") query = query.order("updated_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
    else query = query.order(order, { ascending: false });
    const result = await withTimeout(query.limit(160), 2500, { data: null, error: { message: "resource query timed out" } } as any);
    return result.error ? [] : (result.data || []);
  } catch { return []; }
};

let memo: { promise: Promise<ResourceRow[]>; expires: number } | null = null;
export function loadPublishedResources(force = false): Promise<ResourceRow[]> {
  if (!force && memo && memo.expires > Date.now()) return memo.promise;
  const promise = (async () => {
    const [articles, mcqs, flashcards, papers, essays, stories, cases, unitGroups] = await Promise.all([
      safeRows("articles", "id,title,slug,category,unit_id,content_type,content_kind,exam_type,exam_year,unit,semester_number,source_type,created_at,updated_at,featured_image,og_image_url,meta_description"),
      safeRows("mcq_sets", "id,title,slug,category,unit_id,content_type,exam_type,exam_year,unit,semester_number,source_type,owner_id,publication_destinations,created_at,updated_at,featured_image,og_image_url,meta_description"),
      safeRows("flashcard_sets", "id,title,slug,category,unit_id,source_type,owner_id,created_at,updated_at,featured_image,og_image_url,meta_description"),
      safeRows("full_papers", "id,title,slug,category,academic_year,exam_type,exam_year,unit,exam_date,created_at,updated_at,meta_description", "created_at"),
      // only how many questions each has: the questions themselves are a megabyte
      siteRows<any>("essays", "id,title,slug,category,article_id,created_at,updated_at,og_image_url,meta_description,short_answer_questions__len,long_answer_questions__len", "created_at", 160).then((r) => r ?? []),
      safeRows("stories", "id,title,slug,category,created_at,cover_image_url,featured_image,og_image_url,meta_description", "created_at"),
      withTimeout(
        Promise.resolve((supabase as any).from("ai_cases").select("id,title,rotation,created_at,status").eq("status", "published").order("created_at", { ascending: false }).limit(80))
          .then((r: any) => r.error ? [] : r.data || []).catch(() => []),
        2500,
        [] as any[],
      ),
      Promise.all([1, 2, 3, 4, 5, 6].map(async (year) =>
        (await withTimeout(getUnitsForYear(year).catch(() => []), 2500, [])).map((unit) => ({ id: unit.id, year, unit: unit.name }))
      )),
    ]);
    const unitById = new Map<string, { year: number; unit: string }>();
    for (const group of unitGroups) for (const unit of group) unitById.set(unit.id, { year: unit.year, unit: unit.unit });
    const rows: ResourceRow[] = [];
    for (const r of articles as any[]) {
      const kind = kindFrom(r.title, r.exam_type || r.category, r.content_type || r.content_kind);
      const linked = r.unit_id ? unitById.get(String(r.unit_id)) : undefined;
      rows.push({ key: "a:" + r.id, title: r.title, to: buildBlogPath(r), kind, year: linked?.year ?? yearNumber(r.category), unit: linked?.unit ?? getCategoryDisplayName(r.unit || r.category || "Medicine"), at: timestamp(r.created_at, r.updated_at), image: cleanImage(r.title, r.featured_image, r.og_image_url), description: r.meta_description, semester: Number(r.semester_number) || null, mergeKey: ["article", r.category, r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), r.unit || "", r.exam_year || "", r.exam_type || "", r.content_kind || "", r.source_type || ""].join(":") });
    }
    for (const r of mcqs as any[]) {
      if (!isPublicMcqSet(r)) continue;
      const text = String(r.title || "") + " " + String(r.exam_type || "") + " " + String(r.category || "");
      const destinations = Array.isArray(r.publication_destinations) ? r.publication_destinations : [];
      const kind: ResourceKind = /\bcat\b|continuous assessment/i.test(text) ? "CAT" : destinations.includes("past_papers") ? "Past paper" : "MCQ bank";
      const linked = r.unit_id ? unitById.get(String(r.unit_id)) : undefined;
      rows.push({ key: "m:" + r.id, title: r.title, to: buildMcqPath(r), kind, year: linked?.year ?? yearNumber(r.category), unit: linked?.unit ?? getCategoryDisplayName(r.unit || r.category || "Medicine"), at: timestamp(r.created_at, r.updated_at), image: cleanImage(r.title, r.featured_image, r.og_image_url), description: r.meta_description, semester: Number(r.semester_number) || null, mergeKey: ["mcq", r.category, r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), r.source_type || "default", r.exam_year || "undated", r.owner_id || "public"].join(":") });
    }
    for (const r of flashcards as any[]) {
      const linked = r.unit_id ? unitById.get(String(r.unit_id)) : undefined;
      rows.push({ key: "f:" + r.id, title: r.title, to: "/flashcards/" + (r.slug || r.id), kind: "Flashcards", year: linked?.year ?? yearNumber(r.category), unit: linked?.unit ?? getCategoryDisplayName(r.category || "Medicine"), at: timestamp(r.created_at, r.updated_at), image: cleanImage(r.title, r.featured_image, r.og_image_url), description: r.meta_description, semester: null, mergeKey: ["flashcard", r.category, r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), r.source_type || "default", r.owner_id || "public"].join(":") });
    }
    for (const r of papers as any[]) rows.push({ key: "p:" + r.id, title: r.title, to: "/papers/" + (r.slug || r.id), kind: kindFrom(r.title, r.exam_type || r.category), year: yearNumber(r.category, Number(r.academic_year) || null), unit: getCategoryDisplayName(r.unit || r.category || "Examinations"), at: timestamp(r.created_at, r.updated_at), image: null, description: r.meta_description, semester: semesterFromDate(r.exam_date) });
    const articleById = new Map((articles as any[]).map((article) => [String(article.id), article]));
    for (const r of essays as any[]) {
      if (!(Number(r.short_answer_questions__len) + Number(r.long_answer_questions__len) > 0)) continue;
      const sourceArticle = r.article_id ? articleById.get(String(r.article_id)) : undefined;
      const linked = sourceArticle?.unit_id ? unitById.get(String(sourceArticle.unit_id)) : undefined;
      const category = sourceArticle?.category || r.category;
      const kind = kindFrom(r.title, category);
      rows.push({ key: "e:" + r.id, title: r.title, to: "/essays/" + (r.slug || r.id), kind: kind === "Study note" ? "Essay / SAQ" : kind, year: linked?.year ?? yearNumber(category), unit: linked?.unit ?? getCategoryDisplayName(sourceArticle?.unit || category || "Written revision"), at: timestamp(r.created_at, r.updated_at), image: cleanImage(r.title, r.og_image_url), description: r.meta_description, semester: Number(sourceArticle?.semester_number) || null, mergeKey: ["essay", category, r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()].join(":") });
    }
    for (const r of stories as any[]) rows.push({ key: "s:" + r.id, title: r.title, to: buildStoryPath(r), kind: "Student story", year: yearNumber(r.category), unit: getCategoryDisplayName(r.category || "Student life"), at: timestamp(r.created_at), image: cleanImage(r.title, r.cover_image_url, r.featured_image, r.og_image_url), description: r.meta_description, semester: null });
    for (const r of cases as any[]) rows.push({ key: "c:" + r.id, title: r.title, to: "/clinical/case/" + r.id, kind: "Clinical case", year: yearNumber(r.rotation), unit: getCategoryDisplayName(r.rotation || "Clinical practice"), at: timestamp(r.created_at), image: null, semester: null });
    for (const n of STATIC_NOTES) {
      const detectedKind = kindFrom(n.title);
      const kind = detectedKind === "Study note" && n.paper ? "Past paper" : detectedKind;
      rows.push({ key: "static:" + n.slug, title: n.title, to: "/notes/" + n.slug, kind, year: n.year, unit: n.unit, at: timestamp(n.updated), image: null, semester: null });
    }
    const unique = new Map<string, ResourceRow>();
    for (const row of rows.filter((r) => r.title && r.to && r.at > 0).map((r) => ({ ...r, title: forReader(r.kind === "Flashcards" ? cleanTopicTitle(r.title.replace(/\s*[:—–-]?\s*Flashcards?$/i, "").replace(/(?:,|\s+(?:and|of|the|with|,))+\s*$/i, "")) : tidyTitle(r.title)) })).sort((a, b) => b.at - a.at)) {
      const key = row.mergeKey || row.to;
      if (!unique.has(key)) unique.set(key, row);
    }
    return [...unique.values()].sort((a, b) => b.at - a.at);
  })().catch(() => []);
  memo = { promise, expires: Date.now() + 5 * 60_000 };
  return promise;
}
