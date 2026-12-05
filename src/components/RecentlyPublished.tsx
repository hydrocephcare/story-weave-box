import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, ClipboardList, FileQuestion, Layers, Stethoscope } from "lucide-react";
import { isPublicMcqSet, hasEssayContent } from "@/lib/content-policy";
import { supabase } from "@/integrations/supabase/client";
import { buildBlogPath, buildMcqPath, getCategoryDisplayName, getYearFromCategory } from "@/lib/store";
import { buildStoryPath } from "@/lib/seo";
import { STATIC_NOTES } from "@/data/staticNotes";
import { useTopicThumbnailInfo } from "@/lib/topicThumbnail";
import { looksLikeScan } from "@/lib/blogImage";
import { cn } from "@/lib/utils";
import { getUnitsForYear } from "@/lib/academic";
import { withTimeout } from "@/lib/withTimeout";

export type ResourceKind = "Study note" | "MCQ bank" | "CAT" | "Timed exam" | "Past paper" | "Essay / SAQ" | "Flashcards" | "Clinical case" | "Student story" | "OSCE";
export interface ResourceRow {
  key: string; title: string; to: string; kind: ResourceKind; year: number | null; unit: string;
  at: number; image: string | null; description?: string | null; semester: number | null; mergeKey?: string;
}
const DAY = 86_400_000;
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
const kindFrom = (title: string, examType?: string | null, contentType?: string | null): ResourceKind => {
  const text = `${title} ${examType || ""} ${contentType || ""}`.toLowerCase().replace(/[_-]+/g, " ");
  if (/\bosce\b|clinical station/.test(text)) return "OSCE";
  if (/\bcat\b|continuous assessment/.test(text)) return "CAT";
  if (/past paper|main examination|end[- ]of[- ](year|semester)|supplementary exam/.test(text)) return "Past paper";
  if (/weekly exam|timed exam|spot exam/.test(text)) return "Timed exam";
  return "Study note";
};
const safeRows = async (table: string, columns: string, order = "updated_at") => {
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
      safeRows("full_papers", "id,title,slug,category,academic_year,exam_type,exam_year,unit,exam_date,created_at,updated_at,meta_description", "updated_at"),
      safeRows("essays", "id,title,slug,category,article_id,created_at,updated_at,og_image_url,meta_description,short_answer_questions,long_answer_questions"),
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
      rows.push({ key: "a:" + r.id, title: r.title, to: buildBlogPath(r), kind, year: linked?.year ?? yearNumber(r.category), unit: linked?.unit ?? getCategoryDisplayName(r.unit || r.category || "Medicine"), at: timestamp(r.updated_at, r.created_at), image: cleanImage(r.title, r.featured_image, r.og_image_url), description: r.meta_description, semester: Number(r.semester_number) || null, mergeKey: ["article", r.category, r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), r.unit || "", r.exam_year || "", r.exam_type || "", r.content_kind || "", r.source_type || ""].join(":") });
    }
    for (const r of mcqs as any[]) {
      if (!isPublicMcqSet(r)) continue;
      const text = String(r.title || "") + " " + String(r.exam_type || "") + " " + String(r.category || "");
      const destinations = Array.isArray(r.publication_destinations) ? r.publication_destinations : [];
      const kind: ResourceKind = /\bcat\b|continuous assessment/i.test(text) ? "CAT" : destinations.includes("past_papers") ? "Past paper" : "MCQ bank";
      const linked = r.unit_id ? unitById.get(String(r.unit_id)) : undefined;
      rows.push({ key: "m:" + r.id, title: r.title, to: buildMcqPath(r), kind, year: linked?.year ?? yearNumber(r.category), unit: linked?.unit ?? getCategoryDisplayName(r.unit || r.category || "Medicine"), at: timestamp(r.updated_at, r.created_at), image: cleanImage(r.title, r.featured_image, r.og_image_url), description: r.meta_description, semester: Number(r.semester_number) || null, mergeKey: ["mcq", r.category, r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), r.source_type || "default", r.exam_year || "undated", r.owner_id || "public"].join(":") });
    }
    for (const r of flashcards as any[]) {
      const linked = r.unit_id ? unitById.get(String(r.unit_id)) : undefined;
      rows.push({ key: "f:" + r.id, title: r.title, to: "/flashcards/" + (r.slug || r.id), kind: "Flashcards", year: linked?.year ?? yearNumber(r.category), unit: linked?.unit ?? getCategoryDisplayName(r.category || "Medicine"), at: timestamp(r.updated_at, r.created_at), image: cleanImage(r.title, r.featured_image, r.og_image_url), description: r.meta_description, semester: null, mergeKey: ["flashcard", r.category, r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), r.source_type || "default", r.owner_id || "public"].join(":") });
    }
    for (const r of papers as any[]) rows.push({ key: "p:" + r.id, title: r.title, to: "/papers/" + (r.slug || r.id), kind: kindFrom(r.title, r.exam_type || r.category), year: yearNumber(r.category, Number(r.academic_year) || null), unit: getCategoryDisplayName(r.unit || r.category || "Examinations"), at: timestamp(r.updated_at, r.created_at), image: null, description: r.meta_description, semester: semesterFromDate(r.exam_date) });
    const articleById = new Map((articles as any[]).map((article) => [String(article.id), article]));
    for (const r of essays as any[]) {
      if (!hasEssayContent(r)) continue;
      const sourceArticle = r.article_id ? articleById.get(String(r.article_id)) : undefined;
      const linked = sourceArticle?.unit_id ? unitById.get(String(sourceArticle.unit_id)) : undefined;
      const category = sourceArticle?.category || r.category;
      const kind = kindFrom(r.title, category);
      rows.push({ key: "e:" + r.id, title: r.title, to: "/essays/" + (r.slug || r.id), kind: kind === "Study note" ? "Essay / SAQ" : kind, year: linked?.year ?? yearNumber(category), unit: linked?.unit ?? getCategoryDisplayName(sourceArticle?.unit || category || "Written revision"), at: timestamp(r.updated_at, r.created_at), image: cleanImage(r.title, r.og_image_url), description: r.meta_description, semester: Number(sourceArticle?.semester_number) || null, mergeKey: ["essay", category, r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()].join(":") });
    }
    for (const r of stories as any[]) rows.push({ key: "s:" + r.id, title: r.title, to: buildStoryPath(r), kind: "Student story", year: yearNumber(r.category), unit: getCategoryDisplayName(r.category || "Student life"), at: timestamp(r.created_at), image: cleanImage(r.title, r.cover_image_url, r.featured_image, r.og_image_url), description: r.meta_description, semester: null });
    for (const r of cases as any[]) rows.push({ key: "c:" + r.id, title: r.title, to: "/clinical/case/" + r.id, kind: "Clinical case", year: yearNumber(r.rotation), unit: getCategoryDisplayName(r.rotation || "Clinical practice"), at: timestamp(r.created_at), image: null, semester: null });
    for (const n of STATIC_NOTES) rows.push({ key: "static:" + n.slug, title: n.title, to: "/notes/" + n.slug, kind: n.paper ? "Past paper" : "Study note", year: n.year, unit: n.unit, at: timestamp(n.updated), image: null, semester: null });
    const unique = new Map<string, ResourceRow>();
    for (const row of rows.filter((r) => r.title && r.to && r.at > 0).sort((a, b) => b.at - a.at)) {
      const key = row.mergeKey || row.to;
      if (!unique.has(key)) unique.set(key, row);
    }
    return [...unique.values()].sort((a, b) => b.at - a.at);
  })().catch(() => []);
  memo = { promise, expires: Date.now() + 30_000 };
  return promise;
}
const ago = (at: number) => {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return days + " days ago";
  return new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};
const kindIcon: Record<ResourceKind, typeof BookOpen> = {
  "Study note": BookOpen, "MCQ bank": FileQuestion, CAT: ClipboardList, "Timed exam": ClipboardList,
  "Past paper": ClipboardList, "Essay / SAQ": BookOpen, Flashcards: Layers, "Clinical case": Stethoscope,
  "Student story": BookOpen, OSCE: Stethoscope,
};
const TYPE_FILTERS: { value: "all" | ResourceKind; label: string }[] = [
  { value: "all", label: "All resources" }, { value: "Study note", label: "Notes" }, { value: "MCQ bank", label: "MCQs" },
  { value: "CAT", label: "CATs" }, { value: "Timed exam", label: "Timed exams" }, { value: "Past paper", label: "Past papers" },
  { value: "Essay / SAQ", label: "Essays & SAQs" }, { value: "Flashcards", label: "Flashcards" },
  { value: "Clinical case", label: "Clinical cases" }, { value: "OSCE", label: "OSCEs" },
];

function RealImage({ row, className }: { row: ResourceRow; className?: string }) {
  const found = useTopicThumbnailInfo(row.title, row.unit, true, row.unit);
  const src = row.image || found?.url || null;
  if (!src) return null;
  return <div className={cn("relative overflow-hidden bg-muted", className)}>
    <img src={src} alt={row.title} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
    {found?.url === src && <a href={found.pageUrl} target="_blank" rel="noreferrer" className="absolute bottom-1 right-1 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-medium text-white" title={`${found.credit} · ${found.license}`}>Image source</a>}
  </div>;
}
function ResourceCard({ row, compact = false, showImage = true }: { row: ResourceRow; compact?: boolean; showImage?: boolean }) {
  const Icon = kindIcon[row.kind];
  return <Link to={row.to} className={cn("group flex min-w-0 overflow-hidden rounded-xl border border-border bg-card transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary", compact ? "gap-3 p-3" : "flex-col")}>
    {!compact && showImage && <RealImage row={row} className="aspect-[16/9] w-full" />}
    <span className={cn("flex min-w-0 flex-1 flex-col", compact ? "py-0.5 pr-1" : "p-3.5")}>
      <span className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
        <span className="text-primary">{row.kind}</span><span>·</span><span>{row.year ? "Y" + row.year : row.unit}</span>
        {row.semester && <><span>·</span><span>Semester {row.semester}</span></>}
      </span>
      <span className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-foreground">{row.title}</span>
      <span className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="truncate">{row.unit}</span><span className="shrink-0">{ago(row.at)}</span>
      </span>
    </span>
  </Link>;
}

/** The homepage/year view is grouped by academic unit; the full library view exposes year, unit and resource-type filters. */
export default function RecentlyPublished({ year, limit = 12, className, showAll = false }: { year?: number; limit?: number; className?: string; directNavigation?: boolean; showAll?: boolean }) {
  const [db, setDb] = useState<ResourceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState<"all" | ResourceKind>("all");
  const [unit, setUnit] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [year, type, unit, query]);
  useEffect(() => {
    let active = true;
    void loadPublishedResources().then((rows) => { if (active) setDb(rows); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const inYear = useMemo(() => db.filter((r) => !year || r.year === year), [db, year]);
  const units = useMemo(() => [...new Set(inYear.map((r) => r.unit).filter(Boolean))].sort(), [inYear]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inYear.filter((r) => (type === "all" || r.kind === type) && (!unit || r.unit === unit) &&
      (!q || `${r.title} ${r.unit} ${r.kind}`.toLowerCase().includes(q)));
  }, [inYear, type, unit, query]);
  const grouped = useMemo(() => {
    const map = new Map<string, ResourceRow[]>();
    for (const row of inYear) map.set(row.unit, [...(map.get(row.unit) || []), row]);
    return [...map.entries()].map(([name, rows]) => ({ name, rows: rows.sort((a, b) => b.at - a.at) }))
      .sort((a, b) => b.rows[0].at - a.rows[0].at).slice(0, limit);
  }, [inYear, limit]);
  const counts = useMemo(() => TYPE_FILTERS.map((f) => ({ ...f, count: f.value === "all" ? inYear.length : inYear.filter((r) => r.kind === f.value).length })), [inYear]);
  const pageSize = 18;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visibleRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const chip = (active: boolean) => cn("shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors", active ? "border-foreground bg-foreground text-background" : "border-border bg-background text-muted-foreground hover:border-primary hover:text-primary");
  if (loading) return <section className={cn("mx-auto max-w-6xl", className)}><div className="h-7 w-56 animate-pulse rounded bg-muted" /><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-44 animate-pulse rounded-xl bg-muted/50" />)}</div></section>;
  if (!inYear.length) return null;

  if (showAll) return <section className={cn("mx-auto max-w-6xl", className)}>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">OmpathStudy library</p><h2 className="mt-1 font-serif text-2xl font-bold sm:text-3xl">{year ? `Year ${year} · Latest resources` : "Latest across all years"}</h2><p className="mt-1 text-sm text-muted-foreground">Updated resources from every published content collection, ordered by the latest edit or publication date.</p></div>
      <span className="text-xs text-muted-foreground">{filtered.length.toLocaleString()} resources</span>
    </div>
    <div className="mb-3 flex flex-wrap gap-1.5">{counts.map((f) => <button key={String(f.value)} type="button" onClick={() => setType(f.value)} aria-pressed={type === f.value} className={chip(type === f.value)}>{f.label} <span className="ml-1 opacity-65">{f.count}</span></button>)}</div>
    <div className="mb-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_220px]">
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles, units or resource types…" className="h-10 rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" aria-label="Search latest resources" />
      <select value={unit} onChange={(e) => setUnit(e.target.value)} className="h-10 rounded-lg border border-input bg-card px-3 text-sm" aria-label="Filter by unit"><option value="">All units</option>{units.map((u) => <option key={u} value={u}>{u}</option>)}</select>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visibleRows.map((row, i) => <ResourceCard key={row.key} row={row} showImage={i < 6} />)}</div>
    {pageCount > 1 && <div className="mt-6 flex items-center justify-center gap-3">
      <button type="button" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40">Previous</button>
      <span className="text-xs tabular-nums text-muted-foreground">Page {page} of {pageCount}</span>
      <button type="button" disabled={page === pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40">Next</button>
    </div>}
  </section>;

  return <section className={cn("mx-auto max-w-6xl", className)}>
    <div className="mb-5 flex items-end justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{year ? `Year ${year} · By subject` : "Across all six academic years"}</p><h2 className="mt-1 font-serif text-2xl font-bold sm:text-3xl">{year ? "Latest in each unit" : "Latest by subject"}</h2><p className="mt-1 text-sm text-muted-foreground">Each subject shows its newest published note, question bank, CAT, paper or revision resource.</p></div>
      <Link to={year ? `/recent?year=${year}` : "/recent"} className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-primary hover:underline">View all <ArrowRight className="h-4 w-4" /></Link>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {grouped.map((group) => <div key={group.name} className="min-w-0 rounded-xl border border-border bg-card p-3.5 transition-shadow duration-300 hover:shadow-md">
        <div className="mb-2 flex items-center justify-between gap-2"><h3 className="truncate text-sm font-bold">{group.name}</h3><span className="shrink-0 text-[10px] text-muted-foreground">{group.rows.length} resources</span></div>
        <ResourceCard row={group.rows[0]} />
        {group.rows.length > 1 && <div className="mt-2 space-y-1.5">{group.rows.slice(1, 3).map((r) => <ResourceCard key={r.key} row={r} compact />)}</div>}
      </div>)}
    </div>
  </section>;
}
