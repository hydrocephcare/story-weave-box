import { useEffect, useMemo, useState } from "react";
import { siteRows, siteRpc } from "@/lib/site-data";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, BookOpen, CalendarDays, ClipboardList, FileQuestion, FileText, Layers, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isPublicMcqSet, hasEssayContent } from "@/lib/content-policy";
import { buildBlogPath, buildMcqPath, getCategoryDisplayName, getYearFromCategory } from "@/lib/store";
import { useTopicThumbnailInfo } from "@/lib/topicThumbnail";
import { getSemestersForYear, getUnitsForYear } from "@/lib/academic";
import { looksLikeScan } from "@/lib/blogImage";
import { withTimeout } from "@/lib/withTimeout";
import { classifyAssessmentKind, type AssessmentKind, type AssessmentSource } from "@/lib/assessment-kind";

type Kind = AssessmentKind;
type Source = "article" | "mcq" | "essay" | "full-paper";
interface ExamResource {
  key: string; title: string; href: string; kind: Kind; source: Source; year: number | null;
  semester: number | null; unit: string; examYear: string; at: number; detail: string; mergeKey?: string;
}
const dateOf = (...values: (string | null | undefined)[]) => {
  for (const v of values) { const n = v ? Date.parse(v) : 0; if (n > 0 && Number.isFinite(n)) return n; }
  return 0;
};
const yearOf = (category?: string | null, academicYear?: number | null) => {
  if (academicYear && academicYear >= 1 && academicYear <= 6) return academicYear;
  const m = String(category || "").match(/year\s*([1-6])/i);
  if (m) return Number(m[1]);
  const y = getYearFromCategory(category || "");
  return y ? Number(y.slice(5)) : null;
};
const semesterOf = (semester?: number | null, examDate?: string | null, text = "") => {
  const n = Number(semester);
  if (n >= 1 && n <= 3) return n;
  const match = text.match(/\b(?:semester|sem|trimester|trim)\s*([1-3])\b/i);
  if (match) return Number(match[1]);
  if (examDate) { const month = new Date(examDate).getMonth() + 1; return month >= 9 ? 1 : month <= 4 ? 2 : 3; }
  return null;
};
const unitOf = (unit?: string | null, category?: string | null, year?: number | null) => {
  const value = String(unit || category || "Unclassified").replace(/^(?:weekly exam|spot exam|past paper|question bank)\s*:\s*/i, "").replace(/^year\s*[1-6]\s*:\s*/i, "").trim();
  const display = getCategoryDisplayName(value || "Unclassified");
  if (year === 4 && display.toLowerCase() === "surgery") return "General Surgery";
  return display;
};
const normalKey = (value: string) => value.toLowerCase().replace(/^(?:weekly exam|spot exam|past paper|question bank)\s*:\s*/i, "").replace(/^year\s*[1-6]\s*:\s*/i, "").replace(/[^a-z0-9]+/g, " ").trim();
const curriculumSemester = (map: Map<string, number>, year: number | null, unit: string, category: string) => {
  if (!year) return null;
  for (const value of [unit, category]) {
    const key = normalKey(value);
    const found = map.get(year + ":" + key);
    if (found) return found;
  }
  if (year === 4 && [unit, category].some((v) => normalKey(v) === "surgery")) return map.get("4:general surgery") || null;
  return null;
};
const kindOf = (title: string, examType = "", contentType = "", contentKind = "", source: Source): Kind =>
  classifyAssessmentKind(title, examType, contentType, contentKind, source as AssessmentSource);
// The list only needs how many questions each essay has, not the questions themselves (they were 2 MB of the download).
const slimEssays = (rows: any[]) => rows.map((r) => ("short_answer_questions__len" in r
  ? { ...r, short_answer_questions: Array.from({ length: Number(r.short_answer_questions__len) || 0 }), long_answer_questions: Array.from({ length: Number(r.long_answer_questions__len) || 0 }) }
  : r));
const queryRows = async (table: string, columns: string, order = "updated_at") => {
  const direct = await siteRows(table, columns, order, 1800);
  if (direct) return direct;
  let q = (supabase as any).from(table).select(columns.replace(/__len/g, "")).eq("published", true).is("deleted_at", null);
  if (order === "updated_at") q = q.order("updated_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
  else q = q.order(order, { ascending: false });
  const result = await withTimeout(
    q.limit(1800),
    2500,
    { data: null, error: new Error("Assessment catalogue query timed out") } as any,
  );
  if (result.error) throw result.error;
  return result.data || [];
};

function Photo({ resource }: { resource: ExamResource }) {
  const photo = useTopicThumbnailInfo(resource.unit, resource.unit, true, resource.unit);
  if (!photo) return null;
  return <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-muted">
    <img src={photo.url} alt={resource.unit} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
    <a href={photo.pageUrl} target="_blank" rel="noreferrer" className="absolute bottom-1 right-1 rounded bg-black/65 px-1.5 py-0.5 text-[9px] text-white">Image source</a>
  </div>;
}
function Card({ resource, showImage = true }: { resource: ExamResource; showImage?: boolean }) {
  const icon = resource.kind === "MCQ bank" || resource.kind === "MCQ paper" ? FileQuestion : resource.kind === "Written practice" || resource.kind === "SAQ" || resource.kind === "LAQ" ? BookOpen : ClipboardList;
  const Icon = icon;
  return <article className="group flex min-w-0 flex-col rounded-xl border border-border bg-card p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
    {showImage && <Photo resource={resource} />}
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
      <span className="text-primary">{resource.kind}</span><span>·</span><span>Year {resource.year || "—"}</span>
      {resource.semester && <><span>·</span><span>Semester {resource.semester}</span></>}
    </div>
    <h3 className="mt-1.5 line-clamp-3 text-sm font-bold leading-snug text-foreground">{resource.title}</h3>
    <p className="mt-1 text-xs text-muted-foreground">{resource.unit}{resource.examYear ? ` · ${resource.examYear}` : ""}</p>
    <div className="mt-auto flex items-center justify-between gap-2 pt-3">
      <span className="text-[10px] text-muted-foreground">{resource.detail}</span>
      <Link to={resource.href} className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-primary hover:underline">Open <ArrowRight className="h-3.5 w-3.5" /></Link>
    </div>
  </article>;
}

export default function PapersLibrary() {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<ExamResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const year = params.get("year") === "all" || !params.get("year") ? null : Number(params.get("year")) || null;
  const semester = params.get("semester") ? Number(params.get("semester")) : null;
  const kind = (params.get("type") || "all") as "all" | Kind;
  const unit = params.get("unit") || "";
  useEffect(() => { setPage(1); }, [year, semester, kind, unit, query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    void (async () => {
      const [articles, mcqs, catalogRows, essays, papers, curriculum] = await Promise.all([
        queryRows("articles", "id,title,slug,category,unit_id,content_type,content_kind,exam_type,exam_year,unit,semester_number,source_type,created_at,updated_at"),
        queryRows("mcq_sets", "id,title,slug,category,unit_id,content_type,exam_type,exam_year,unit,semester_number,created_at,updated_at,source_type,owner_id"),
        siteRpc("exam_catalog").then((d) => d ?? (supabase as any).rpc("exam_catalog", undefined, { get: true }).then((r: any) => r.error ? [] : r.data || [])).catch(() => []),
        queryRows("essays", "id,title,slug,article_id,category,created_at,updated_at,short_answer_questions__len,long_answer_questions__len").then(slimEssays),
        queryRows("full_papers", "id,title,slug,category,academic_year,exam_type,exam_year,unit,exam_date,duration_minutes,created_at,updated_at,mcqs,essay_questions,short_answer_questions,long_answer_questions"),
        Promise.all([1,2,3,4,5,6].map(async (y) => {
          const [units, semesters] = await Promise.all([withTimeout(getUnitsForYear(y).catch(() => []), 2500, []), withTimeout(getSemestersForYear(y).catch(() => []), 2500, [])]);
          return units.map((u) => ({ id: u.id, year: y, unit: u.name, legacy: u.legacy_category || "", semester: semesters.find((sem) => sem.id === u.semester_id)?.semester_number || null }));
        })),
      ]);
      if (!active) return;
      const semesterMap = new Map<string, number>();
      const catalogById = new Map<string, any>();
      for (const row of catalogRows || []) {
        const prior = catalogById.get(String((row as any).id));
        if (!prior || (row as any).kind === "past_paper" || (prior.kind !== "past_paper" && (row as any).kind === "bank")) catalogById.set(String((row as any).id), row);
      }
      for (const group of curriculum) for (const u of group) if (u.semester) {
        semesterMap.set(u.year + ":" + normalKey(u.unit), u.semester);
        if (u.legacy) semesterMap.set(u.year + ":" + normalKey(u.legacy), u.semester);
      }
      const unitById = new Map<string, { year: number; unit: string; semester: number | null }>();
      for (const group of curriculum) for (const u of group) unitById.set(String((u as any).id || ""), { year: u.year, unit: u.unit, semester: u.semester });
      const next: ExamResource[] = [];
      for (const r of articles as any[]) {
        const kind = kindOf(r.title, `${r.exam_type || ""} ${r.category || ""}`, r.content_type, r.content_kind, "article");
        if (kind === "Written practice" && !/\bmcq\b|\bsaq\b|\blaq\b|question bank|questions & answers/i.test(r.title)) continue;
        const linked = r.unit_id ? unitById.get(String(r.unit_id)) : undefined;
        const resourceYear = linked?.year ?? yearOf(r.category);
        const resourceUnit = linked?.unit ?? unitOf(r.unit, r.category, resourceYear);
        next.push({ key: "a:" + r.id, title: r.title, href: buildBlogPath(r), kind, source: "article", year: resourceYear, semester: linked?.semester || semesterOf(r.semester_number, null, r.title + " " + r.category) || curriculumSemester(semesterMap, resourceYear, resourceUnit, r.category || ""), unit: resourceUnit, examYear: r.exam_year || "", at: dateOf(r.updated_at, r.created_at), detail: "Study paper", mergeKey: ["article", r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), r.category, r.unit || "", r.exam_year || "", r.exam_type || "", r.content_kind || "", r.source_type || ""].join(":") });
      }
      for (const r of mcqs as any[]) {
        if (!isPublicMcqSet(r)) continue;
        const derivedKind = kindOf(r.title, `${r.exam_type || ""} ${r.category || ""}`, r.content_type, "", "mcq");
        const catalogKind = catalogById.get(r.id)?.kind;
        const kind: Kind = derivedKind === "CAT" || derivedKind === "End-semester exam" || derivedKind === "Timed exam" || derivedKind === "Past paper" || derivedKind === "MCQ paper" ? derivedKind : catalogKind === "past_paper" ? "Past paper" : "MCQ bank";
        const linked = r.unit_id ? unitById.get(String(r.unit_id)) : undefined;
        const resourceYear = linked?.year ?? yearOf(r.category);
        const resourceUnit = linked?.unit ?? unitOf(r.unit, r.category, resourceYear);
        next.push({ key: "m:" + r.id, title: r.title, href: buildMcqPath(r), kind, source: "mcq", year: resourceYear, semester: linked?.semester || semesterOf(r.semester_number, null, r.title + " " + r.category) || curriculumSemester(semesterMap, resourceYear, resourceUnit, r.category || ""), unit: resourceUnit, examYear: r.exam_year || "", at: dateOf(r.updated_at, r.created_at), detail: "MCQ practice", mergeKey: ["mcq", r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), r.category, r.source_type || "default", r.exam_year || "undated", r.owner_id || "public"].join(":") });
      }
      const articleById = new Map((articles as any[]).map((article) => [String(article.id), article]));
      for (const r of essays as any[]) {
        if (!hasEssayContent(r)) continue;
        const sourceArticle = r.article_id ? articleById.get(String(r.article_id)) : undefined;
        const category = sourceArticle?.category || r.category;
        const linked = sourceArticle?.unit_id ? unitById.get(String(sourceArticle.unit_id)) : undefined;
        const resourceYear = linked?.year ?? yearOf(category);
        const resourceUnit = linked?.unit ?? unitOf(sourceArticle?.unit, category, resourceYear);
        const hasSAQ = Array.isArray(r.short_answer_questions) && r.short_answer_questions.length > 0;
        const hasLAQ = Array.isArray(r.long_answer_questions) && r.long_answer_questions.length > 0;
        const kinds: Kind[] = [
          ...(hasSAQ ? ["SAQ" as const] : []),
          ...(hasLAQ ? ["LAQ" as const] : []),
          ...(!hasSAQ && !hasLAQ ? [kindOf(r.title, category || "", "", "", "essay")] : []),
        ];
        for (const kind of kinds) next.push({
          key: "e:" + r.id + ":" + kind, title: r.title, href: "/essays/" + (r.slug || r.id), kind, source: "essay", year: resourceYear,
          semester: linked?.semester || semesterOf(null, null, r.title + " " + category) || curriculumSemester(semesterMap, resourceYear, resourceUnit, category || ""),
          unit: resourceUnit, examYear: "", at: dateOf(r.updated_at, r.created_at),
          detail: kind === "SAQ" ? `${r.short_answer_questions.length} short-answer questions with model answers` : kind === "LAQ" ? `${r.long_answer_questions.length} long-answer questions with model answers` : "Written questions with model answers",
          mergeKey: ["essay", kind, r.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), category].join(":"),
        });
      }
      for (const r of papers as any[]) {
        const baseKind = kindOf(r.title, r.exam_type, "", "", "full-paper");
        const written = (r.essay_questions?.length || 0) + (r.short_answer_questions?.length || 0) + (r.long_answer_questions?.length || 0);
        const paperYear = yearOf(r.category, Number(r.academic_year) || null);
        const paperSemester = semesterOf(null, r.exam_date, r.title) || curriculumSemester(semesterMap, paperYear, unitOf(r.unit, r.category, paperYear), r.category || "");
        const paperUnit = unitOf(r.unit, r.category, paperYear);
        const href = "/papers/" + (r.slug || r.id);
        const base = { title: r.title, href, source: "full-paper" as const, year: paperYear, semester: paperSemester, unit: paperUnit, examYear: r.exam_year || "", at: dateOf(r.updated_at, r.created_at) };
        const mcqOnlyPaper = (r.mcqs?.length || 0) > 0 && written === 0 && /mcq|multiple choice/.test(`${r.title} ${r.exam_type}`.toLowerCase());
        next.push({ ...base, key: "p:" + r.id, kind: mcqOnlyPaper ? "MCQ paper" : baseKind, detail: `${r.mcqs?.length || 0} MCQs · ${written} written questions` });
        if ((r.short_answer_questions?.length || 0) > 0) next.push({ ...base, key: "p:" + r.id + ":saq", kind: "SAQ", detail: `${r.short_answer_questions.length} short-answer questions`, mergeKey: "full-paper-saq:" + r.id });
        if ((r.long_answer_questions?.length || 0) > 0) next.push({ ...base, key: "p:" + r.id + ":laq", kind: "LAQ", detail: `${r.long_answer_questions.length} long-answer questions`, mergeKey: "full-paper-laq:" + r.id });
      }
      const unique = new Map<string, ExamResource>();
      for (const r of next.filter((x) => x.title && x.href && x.at > 0).sort((a, b) => b.at - a.at)) {
        const key = r.mergeKey || r.href;
        if (!unique.has(key)) unique.set(key, r);
      }
      setRows([...unique.values()].sort((a, b) => b.at - a.at));
    })().catch(() => { if (active) { setRows([]); setLoadError(true); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retryKey]);

  const yearRows = useMemo(() => rows.filter((r) => !year || r.year === year), [rows, year]);
  const units = useMemo(() => [...new Set(yearRows.map((r) => r.unit).filter(Boolean))].sort(), [yearRows]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return yearRows.filter((r) => (kind === "all" || r.kind === kind) && (!semester || r.semester === semester) && (!unit || r.unit === unit) &&
      (!q || `${r.title} ${r.unit} ${r.kind} ${r.examYear}`.toLowerCase().includes(q)));
  }, [yearRows, kind, semester, unit, query]);
  const counts = useMemo(() => {
    const types: ("all" | Kind)[] = ["all", "CAT", "End-semester exam", "Timed exam", "Past paper", "MCQ paper", "MCQ bank", "SAQ", "LAQ", "Written practice"];
    return types.map((t) => ({ type: t, count: t === "all" ? yearRows.length : yearRows.filter((r) => r.kind === t).length }));
  }, [yearRows]);
  const pageSize = 24;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visibleRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const grouped = useMemo(() => {
    const map = new Map<string, ExamResource[]>();
    for (const r of visibleRows) {
      const key = r.semester ? `Semester ${r.semester}` : "Semester not recorded";
      map.set(key, [...(map.get(key) || []), r]);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  }, [visibleRows]);
  const setFilter = (key: string, value: string) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); setParams(next, { replace: true }); };
  const retryLoad = () => setRetryKey((value) => value + 1);

  return <main className="min-h-screen bg-background">
    <Helmet>
      <title>CATs, Exams & Past Papers by Year and Semester | OmpathStudy</title>
      <meta name="description" content="Browse medical CATs, end-semester exams, past papers, MCQ papers and banks, SAQs and LAQs by academic year, semester and unit." />
      <link rel="canonical" href="https://www.ompathstudy.com/papers" />
    </Helmet>
    <header className="border-b border-border bg-card">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-11">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">OmpathStudy · Exam library</p>
        <div className="mt-2 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">CATs, examinations & past papers</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">One place for every published assessment: CATs, end-semester exams, past papers, MCQ papers and banks, SAQs and LAQs. Filter by year, semester, unit and assessment type.</p>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[["CATs",yearRows.filter(r=>r.kind==="CAT").length],["Exams",yearRows.filter(r=>r.kind==="Timed exam" || r.kind==="End-semester exam").length],["Papers",yearRows.filter(r=>r.kind==="Past paper").length]].map(([label,n])=><div key={String(label)} className="min-w-[82px] rounded-lg border border-border px-3 py-2.5"><p className="text-xl font-bold tabular-nums">{loading || loadError ? "—" : n}</p><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p></div>)}
          </div>
        </div>
      </div>
    </header>
    <section className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto max-w-7xl space-y-3 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap gap-1.5" aria-label="Academic year">
          <button onClick={() => setFilter("year","all")} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${!year ? "bg-foreground text-background" : "border border-border hover:border-primary"}`}>All years</button>
          {[1,2,3,4,5,6].map((y)=><button key={y} onClick={()=>setFilter("year",String(y))} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${year===y ? "bg-foreground text-background" : "border border-border hover:border-primary"}`}>Year {y}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[210px] flex-1 sm:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Search Surgery, IMED, CAT 1…" className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm outline-none focus:border-primary" /></label>
          <select value={unit} onChange={(e)=>setFilter("unit",e.target.value)} className="h-10 max-w-[220px] rounded-lg border border-input bg-card px-3 text-sm"><option value="">All units</option>{units.map((u)=><option key={u} value={u}>{u}</option>)}</select>
          <select value={semester ? String(semester) : ""} onChange={(e)=>setFilter("semester",e.target.value)} className="h-10 rounded-lg border border-input bg-card px-3 text-sm"><option value="">All semesters</option><option value="1">Semester 1</option><option value="2">Semester 2</option><option value="3">Semester 3</option></select>
          <Link to="/papers/archive" className="inline-flex h-10 items-center gap-1 rounded-lg border border-border px-3 text-xs font-semibold hover:border-primary"><Layers className="h-3.5 w-3.5" /> Scanned archive</Link>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {counts.map(({type:t,count})=><button key={t} disabled={loading || loadError} onClick={()=>setFilter("type",t==="all"?"all":t)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${kind===t ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground hover:border-primary"} disabled:cursor-not-allowed disabled:opacity-60`}>{t==="all"?"All":t} <span className="ml-1 opacity-70">{loading || loadError ? "—" : count}</span></button>)}
        </div>
      </div>
    </section>
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-5 flex items-center justify-between gap-3"><h2 className="font-serif text-xl font-bold">{year ? `Year ${year} assessments` : "Assessments across all years"}</h2><span className="text-xs text-muted-foreground">{loading ? "Loading…" : loadError ? "Temporarily unavailable" : `${filtered.length.toLocaleString()} resources`}</span></div>
      {loading ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({length:6},(_,i)=><div key={i} className="h-48 animate-pulse rounded-xl bg-muted/50" />)}</div>
      : loadError ? <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-5 py-14 text-center"><h3 className="font-serif text-lg font-bold">The assessment library could not be loaded</h3><p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">Published assessments have not been deleted. The library service is temporarily unavailable, so the page is not treating a failed data request as an empty catalogue.</p><button type="button" onClick={retryLoad} className="mt-4 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">Try again</button></div>
      : grouped.length ? <div className="space-y-8">{grouped.map(([semesterName,list])=><section key={semesterName}><div className="mb-3 flex items-center justify-between border-b border-border pb-2"><h3 className="font-serif text-lg font-bold">{semesterName}</h3><span className="text-xs text-muted-foreground">{list.length} resources</span></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map((r,i)=><Card key={r.key} resource={r} showImage={i === 0} />)}</div></section>)}</div>

      : <div className="rounded-xl border border-dashed border-border px-5 py-14 text-center"><FileText className="mx-auto h-8 w-8 text-muted-foreground" /><h3 className="mt-3 font-serif text-lg font-bold">No matching assessments</h3><p className="mt-1 text-sm text-muted-foreground">Try another year, semester, unit or resource type.</p><button onClick={()=>{setQuery("");setParams(new URLSearchParams());}} className="mt-4 rounded-lg border border-border px-4 py-2 text-xs font-semibold hover:border-primary">Clear filters</button></div>}
      {pageCount > 1 && <div className="mt-7 flex items-center justify-center gap-3">
        <button type="button" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40">Previous</button>
        <span className="text-xs tabular-nums text-muted-foreground">Page {page} of {pageCount}</span>
        <button type="button" disabled={page === pageCount} onClick={() => setPage((p) => Math.min(pageCount, p + 1))} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40">Next</button>
      </div>}
    </div>
  </main>;
}
