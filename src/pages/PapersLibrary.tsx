import { forReader, useCampusPlan } from "@/lib/campus";
import { useEffect, useMemo, useState } from "react";
import { siteRows, siteRpc } from "@/lib/site-data";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, ChevronDown, CloudUpload, FileText } from "lucide-react";
import PageBand from "@/components/PageBand";
import ExamCover from "@/components/ExamCover";
import StickyRail from "@/components/StickyRail";
import { iconFor } from "@/components/UnitTile";
import { unitLabel } from "@/lib/unitGroups";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { isPublicMcqSet, hasEssayContent } from "@/lib/content-policy";
import { buildBlogPath, buildMcqPath, getCategoryDisplayName, getYearFromCategory } from "@/lib/store";
import { getSemestersForYear, getUnitsForYear } from "@/lib/academic";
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
const COUNTED = ["mcqs", "essay_questions", "short_answer_questions", "long_answer_questions"];
const slimPapers = (rows: any[]) => rows.map((r) => ("mcqs__len" in r ? { ...r, ...Object.fromEntries(COUNTED.map((k) => [k, Array.from({ length: Number(r[`${k}__len`]) || 0 })])) } : r));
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

type Tab = "cat" | "exam" | "past" | "weekly" | "mcq" | "written";
const TABS: { id: "all" | Tab; label: string }[] = [
  { id: "all", label: "All papers" }, { id: "cat", label: "CATs" }, { id: "exam", label: "End of semester" }, { id: "past", label: "Past papers" },
  { id: "weekly", label: "Weekly exams" }, { id: "mcq", label: "MCQ sets" }, { id: "written", label: "Written practice" },
];
/** Which tab a resource sits under. Written questions that belong to a real paper stay with that paper. */
const tabOf = (r: ExamResource): Tab => {
  const t = r.title;
  if (/^weekly\b|spot exam/i.test(t) || r.kind === "Timed exam") return "weekly";
  if (r.kind === "CAT" || /\bCAT\b|continuous assessment/i.test(t)) return "cat";
  if (r.kind === "End-semester exam" || /end[- ]of[- ](?:the[- ])?(?:\w+[- ])?(?:semester|trimester|year)|main exam/i.test(t)) return "exam";
  if (r.kind === "Past paper" || r.kind === "MCQ paper" || /past paper/i.test(t)) return "past";
  return r.kind === "MCQ bank" ? "mcq" : "written";
};
const REAL: Tab[] = ["cat", "exam", "past"];

interface Paper { key: string; title: string; unit: string; year: number | null; sat: string; tab: Tab; at: number; parts: { label: string; href: string }[] }
const baseTitle = (t: string) => t.replace(/\s*[·|]\s*(?:\d+\s*MCQs?|written questions?)\s*$/i, "").trim();
const partLabel = (r: ExamResource) => {
  const n = /(\d+)\s*MCQs?\s*$/i.exec(r.title)?.[1];
  return r.source === "mcq" ? (n ? `${n} MCQs` : "MCQs") : r.source === "essay" ? "Written questions" : r.source === "full-paper" ? "Full paper" : "Read paper";
};
/** The MCQs and the written questions of one exam are saved separately: put them back together as one paper. */
const joinPapers = (rows: ExamResource[]): Paper[] => {
  const map = new Map<string, Paper>();
  for (const r of rows) {
    const title = forReader(baseTitle(r.title)), unit = unitLabel(r.unit), key = `${r.year}|${unit}|${title.toLowerCase()}`;
    const paper = map.get(key);
    const part = { label: partLabel(r), href: r.href };
    if (!paper) { map.set(key, { key, title, unit, year: r.year, sat: /\b(20[012]\d)\b/.exec(title)?.[1] || /\b(20[012]\d)\b/.exec(String(r.examYear))?.[1] || "", tab: tabOf(r), at: r.at, parts: [part] }); continue; }
    if (!paper.parts.some((x) => x.href === part.href)) paper.parts.push(part);
    paper.at = Math.max(paper.at, r.at);
  }
  return [...map.values()].sort((a, b) => b.sat.localeCompare(a.sat) || b.at - a.at);
};

function PaperRow({ paper, showYear }: { paper: Paper; showYear: boolean }) {
  return (
    <li className="flex items-center gap-4 border-b border-border/70 py-4">
      <ExamCover kind={TABS.find((t) => t.id === paper.tab)?.label.replace(/s$/, "").replace("End of semester", "Exam").replace("Written practice", "Written") ?? "Paper"} year={paper.sat} level={showYear && paper.year ? `Year ${paper.year}` : undefined} />
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-2">
      <span className="min-w-0 flex-1 basis-56">
        <Link to={paper.parts[0].href} className="block text-base font-semibold leading-snug hover:text-primary">{paper.title}</Link>
        <span className="mt-0.5 block text-[13px] text-muted-foreground">{[TABS.find((t) => t.id === paper.tab)?.label.replace(/s$/, ""), showYear && paper.year ? `Year ${paper.year}` : "", paper.sat].filter(Boolean).join(" · ")}</span>
      </span>
      <span className="flex flex-wrap gap-2">
        {paper.parts.map((x) => <Link key={x.href} to={x.href} className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-[13px] font-semibold hover:border-primary hover:text-primary">{x.label}</Link>)}
      </span>
      </span>
    </li>
  );
}

export default function PapersLibrary() {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<ExamResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [query, setQuery] = useState(() => params.get("q") || "");
  const [visible, setVisible] = useState(40);
  const plan = useCampusPlan(), word = plan ? "unit" : "subject";
  const year = !plan || params.get("year") === "all" || !params.get("year") ? null : Number(params.get("year")) || null;
  const kind = (params.get("type") || "all") as string;
  const unit = params.get("unit") || "";
  useEffect(() => { setVisible(40); }, [year, kind, unit, query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    void (async () => {
      const [articles, mcqs, catalogRows, essays, papers, curriculum] = await Promise.all([
        queryRows("articles", "id,title,slug,category,unit_id,content_type,content_kind,exam_type,exam_year,unit,semester_number,source_type,created_at,updated_at"),
        queryRows("mcq_sets", "id,title,slug,category,unit_id,content_type,exam_type,exam_year,unit,semester_number,created_at,updated_at,source_type,owner_id"),
        siteRpc("exam_kinds").then((d) => d ?? (supabase as any).rpc("exam_catalog", undefined, { get: true }).then((r: any) => r.error ? [] : r.data || [])).catch(() => []),
        queryRows("essays", "id,title,slug,article_id,category,created_at,updated_at,short_answer_questions__len,long_answer_questions__len").then(slimEssays),
        queryRows("full_papers", "id,title,slug,category,academic_year,exam_type,exam_year,unit,exam_date,duration_minutes,created_at,updated_at,mcqs__len,essay_questions__len,short_answer_questions__len,long_answer_questions__len").then(slimPapers),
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
  const matching = useMemo(() => {
    const q = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return yearRows.filter((r) => { const text = `${r.title} ${r.unit} ${r.kind} ${r.examYear}`.toLowerCase(); return q.every((w) => text.includes(w)); });
  }, [yearRows, query]);
  const papers = useMemo(() => joinPapers(matching), [matching]);
  const wanted = useMemo(() => papers.filter((p) => (kind === "all" ? REAL.includes(p.tab) : p.tab === kind)), [papers, kind]);
  const units = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of wanted) m.set(p.unit, (m.get(p.unit) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [wanted]);
  const activeUnit = unit ? unitLabel(unit) : "";
  const filtered = useMemo(() => (activeUnit ? wanted.filter((p) => p.unit.toLowerCase() === activeUnit.toLowerCase()) : wanted), [wanted, activeUnit]);
  const counts = useMemo(() => {
    // counts follow the other filters, so a number on a tab always matches the list under it
    const base = activeUnit ? papers.filter((p) => p.unit.toLowerCase() === activeUnit.toLowerCase()) : papers;
    return TABS.map((t) => ({ type: t.id, label: t.label, count: base.filter((p) => (t.id === "all" ? REAL.includes(p.tab) : p.tab === t.id)).length }));
  }, [papers, activeUnit]);
  // one unit reads by the year the exam was sat; every unit together reads unit by unit
  const sittings = useMemo(() => {
    const m = new Map<string, Paper[]>();
    for (const p of filtered.slice(0, visible)) { const k = p.sat || "Date not recorded"; m.set(k, [...(m.get(k) ?? []), p]); }
    return [...m.entries()];
  }, [filtered, visible]);
  const setFilter = (key: string, value: string) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); setParams(next, { replace: true }); };
  const openUnit = (name: string) => { setFilter("unit", name); window.scrollTo({ top: 0 }); };
  const retryLoad = () => setRetryKey((value) => value + 1);
  const noun = kind === "mcq" || kind === "written" ? "sets" : "papers";

  return <div className="min-h-screen bg-background">
    <Helmet>
      <title>CATs, Exams and Past Papers by Subject | OmpathStudy</title>
      <meta name="description" content="Browse medical CATs, end-semester exams, past papers, MCQ papers and banks, SAQs and LAQs, arranged by subject with answers." />
      <link rel="canonical" href="https://www.ompathstudy.com/papers" />
    </Helmet>
    <PageBand
      crumbs={activeUnit ? [{ label: "Past papers", to: year ? `/papers?year=${year}` : "/papers" }, { label: activeUnit }] : undefined}
      title={activeUnit ? `${activeUnit} papers` : year ? `Year ${year} past papers` : "Past papers and CATs"}
      lead="Real CATs and exams, with the MCQs and written questions of each paper together."
      aside={activeUnit ? undefined : <Link to="/contribute" className="inline-flex h-11 items-center gap-2 rounded-lg bg-[hsl(var(--highlight))] px-5 text-sm font-bold text-slate-900 hover:brightness-105"><CloudUpload className="h-4 w-4" aria-hidden /> Add a paper</Link>}
      search={{ value: query, onChange: setQuery, placeholder: `Search a ${word}, year or paper, for example surgery 2023` }}
      tabs={[{ value: null, label: "All years" }, ...[1, 2, 3, 4, 5, 6].map((y) => ({ value: y, label: `Year ${y}` }))]}
      tab={year}
      onTab={(y) => { const next = new URLSearchParams(params); next.set("year", y ? String(y) : "all"); next.delete("unit"); setParams(next, { replace: true }); }}
    />
    <div className="mx-auto max-w-6xl gap-10 px-5 py-7 sm:py-9 lg:grid lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="hidden lg:block" aria-label="Units">
        <StickyRail><div className="max-h-[calc(100vh-6rem)] overflow-y-auto [scrollbar-width:none] pr-1">
          <h2 className="pb-1.5 text-sm font-bold">{plan ? "Units" : "Subjects"}</h2>
          <ul className="border-l border-border">
            {[["", counts.find((c) => c.type === kind)?.count ?? 0] as [string, number], ...units].map(([name, n]) => { const on = name.toLowerCase() === activeUnit.toLowerCase(); return <li key={name || "all"}><button type="button" onClick={() => openUnit(name)} aria-current={on ? "page" : undefined} className={cn("-ml-px flex w-full items-baseline justify-between gap-2 border-l-2 py-1.5 pl-3 text-left text-sm", on ? "border-primary font-bold text-primary" : "border-transparent text-muted-foreground hover:border-foreground/40 hover:text-foreground")}><span className="min-w-0">{name || "All subjects"}</span>{!!name && <span className="shrink-0 text-xs tabular-nums opacity-70">{n}</span>}</button></li>; })}
          </ul>
        </div></StickyRail>
      </aside>
      <div className="min-w-0">
        <label className="relative mb-5 block lg:hidden"><span className="sr-only">Unit</span>
          <select value={activeUnit} onChange={(e) => openUnit(e.target.value)} className="h-12 w-full appearance-none rounded-lg border border-input bg-card px-4 pr-10 text-[15px] font-semibold"><option value="">All subjects</option>{units.map(([name, n]) => <option key={name} value={name}>{name} ({n})</option>)}{activeUnit && !units.some(([name]) => name === activeUnit) && <option value={activeUnit}>{activeUnit}</option>}</select>
          <ChevronDown className="pointer-events-none absolute right-3.5 top-4 h-4 w-4 text-muted-foreground" aria-hidden />
        </label>
        <div className="flex gap-5 overflow-x-auto border-b-2 border-foreground" style={{ scrollbarWidth: "none" }} role="group" aria-label="Kind of paper">
          {counts.filter(({ type: t, count }) => t === "all" || count > 0 || kind === t).map(({ type: t, label, count }) => <button key={t} type="button" disabled={loading || loadError} aria-pressed={kind === t} onClick={() => setFilter("type", t === "all" ? "" : t)} className={cn("shrink-0 border-b-[3px] pb-2.5 text-[15px] font-semibold disabled:cursor-not-allowed", kind === t ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{label} <span className="font-normal opacity-70">{loading || loadError ? "—" : count}</span></button>)}
        </div>

        {loading ? <div className="mt-5 space-y-4">{Array.from({ length: 7 }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />)}</div>
        : loadError ? <div role="alert" className="mt-6 rounded-xl border border-amber-500/40 bg-amber-500/5 p-8 text-center"><h2 className="font-serif text-xl font-bold">The assessment library could not be loaded</h2><p className="mx-auto mt-2 max-w-xl text-[15px] leading-relaxed text-muted-foreground">Published assessments have not been deleted. The library is temporarily unavailable, so nothing here should be read as an empty list.</p><button type="button" onClick={retryLoad} className="mt-4 h-11 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground">Try again</button></div>
        : !filtered.length ? <div className="py-14 text-center"><FileText className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden /><h2 className="mt-3 font-serif text-xl font-bold">No matching assessments</h2><p className="mt-1 text-[15px] text-muted-foreground">Try another year, unit or kind. If you have the paper, you can add it.</p><div className="mt-4 flex justify-center gap-3"><button type="button" onClick={() => { setQuery(""); setParams(new URLSearchParams()); }} className="h-11 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground">Clear filters</button><Link to="/contribute" className="inline-flex h-11 items-center rounded-lg border border-border px-5 text-sm font-bold hover:border-primary">Add a paper</Link></div></div>
        : activeUnit ? <>
          {sittings.map(([sat, list]) => <section key={sat} className="pt-7 sm:grid sm:grid-cols-[92px_minmax(0,1fr)] sm:gap-4" aria-label={sat}><h2 className={cn("font-serif font-bold", /^\d/.test(sat) ? "text-2xl tabular-nums" : "pt-3.5 text-[15px] leading-tight text-muted-foreground")}>{sat}</h2><ul className="border-t border-border">{list.map((p) => <PaperRow key={p.key} paper={p} showYear={plan && !year} />)}</ul></section>)}
          {filtered.length > visible && <button type="button" onClick={() => setVisible((n) => n + 40)} className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-border text-sm font-bold hover:bg-muted">Show more {noun} <span className="font-normal text-muted-foreground">{filtered.length - visible} left</span></button>}
        </>
        : units.map(([name, n]) => {
          const Icon = iconFor(name), list = filtered.filter((p) => p.unit === name);
          return <section key={name} className="pt-8" aria-label={name}>
            <div className="flex items-center gap-4 border-b border-border pb-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-6 w-6" aria-hidden /></span>
              <div className="min-w-0 flex-1"><h2 className="font-serif text-xl font-bold leading-tight">{name}</h2><p className="text-[13px] text-muted-foreground">{n} {n === 1 ? noun.slice(0, -1) : noun}</p></div>
              {n > 4 && <button type="button" onClick={() => openUnit(name)} className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-primary hover:underline">See all {n} <ArrowRight className="h-4 w-4" aria-hidden /></button>}
            </div>
            <ul>{list.slice(0, 4).map((p) => <PaperRow key={p.key} paper={p} showYear={plan && !year} />)}</ul>
          </section>;
        })}
      </div>
    </div>
  </div>;
}
