import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { buildBlogPath, getCategoryDisplayName } from "@/lib/store";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, CircleDashed, FileText, ScanLine } from "lucide-react";
import DriveFileViewer, { type DriveFile } from "@/components/DriveFileViewer";
import { startDownload } from "@/lib/driveDownload";
import { COURSE_OUTLINES } from "@/data/courseOutlines";
import { PAPER_NOTES, TRIMESTER_LABEL, trimesterOf, type PaperNote } from "@/data/staticNotes";
import { updateMetaTags } from "@/lib/seo";
import ContentCredit from "@/components/ContentCredit";
import PaperScanButton from "@/components/PaperScanButton";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthOf = (p: PaperNote) => (p.paper.sat ? Number(p.paper.sat.split("-")[1]) : null);
const yearOf = (p: PaperNote) => (p.paper.sat ? Number(p.paper.sat.split("-")[0]) : null);
const counts = (p: PaperNote["paper"]) => [p.mcq ? `${p.mcq} MCQ` : "", p.saq ? `${p.saq} written` : ""].filter(Boolean).join(" · ");
/** Newest sitting first; undated papers last. */
const bySitting = (a: PaperNote, b: PaperNote) => (b.paper.sat ?? "").localeCompare(a.paper.sat ?? "");

const outlineName = (id: string) => COURSE_OUTLINES.find((o) => o.id === id)?.department ?? id;
/** Which outline each topic id belongs to, so a mixed paper counts towards every unit it touches. */
const OWNER = new Map<string, string>();
for (const o of COURSE_OUTLINES) for (const s of o.sections) for (const i of s.items) OWNER.set(i.id, o.id);
const papersTouching = (outlineId: string) => PAPER_NOTES.filter((p) => p.paper.topics.some((t) => OWNER.get(t) === outlineId));

function PaperCard({ p }: { p: PaperNote }) {
  const m = monthOf(p);
  return (
    <li>
      <Link to={`/notes/${p.slug}`} className="block rounded-xl border border-border bg-card p-3.5 transition-colors hover:border-primary/50">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          <span className="text-primary">{p.paper.satLabel}</span><span>·</span><span>{p.paper.code}</span><span>·</span><span>{p.paper.kind}</span>
          {!p.paper.complete && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-700 dark:text-amber-300">Pages missing</span>}
        </p>
        <h3 className="mt-1 text-[15px] font-bold leading-snug text-foreground">{p.title}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{counts(p.paper)}{m ? ` · ${MONTHS[m - 1]}` : ""}{p.paper.printed ? ` · printed as "${p.paper.printed}"` : ""}</p>
      </Link>
      <PaperScanButton driveId={p.paper.driveId} name={p.paper.source} className="mt-2" />
    </li>
  );
}

/** /papers: past papers by trimester, month and unit, and what each unit's papers have (and have not) asked from the course outline. */
/** The scanned PDFs the papers were typed up from, so a student can check any question against the original page. */
function ScanLibrary({ year }: { year: number }) {
  const scans = useMemo<DriveFile[]>(() => {
    const ids = new Map<string, string>();
    for (const p of PAPER_NOTES) if (p.year === year && p.paper.driveId && !ids.has(p.paper.driveId)) ids.set(p.paper.driveId, p.paper.source || "Scanned papers");
    return [...ids].map(([id, name]) => [id, name, "pdf"] as DriveFile);
  }, [year]);
  const [open, setOpen] = useState<number | null>(null);
  if (!scans.length) return null;
  return (
    <section className="mt-5 rounded-xl border border-border bg-card p-4">
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"><ScanLine className="h-4 w-4 text-primary" /> Scanned papers (PDF)</p>
      <p className="mt-1 text-xs text-muted-foreground">The original scanned pages each paper was typed up from. Read them here, or download.</p>
      <ul className="mt-2 grid gap-1.5">
        {scans.map((s, i) => (
          <li key={s[0]}>
            <button type="button" onClick={() => setOpen(i)} className="flex w-full items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm font-semibold text-foreground hover:border-primary/50 hover:text-primary"><FileText className="h-4 w-4 shrink-0 text-primary" /> <span className="min-w-0 flex-1 truncate">{s[1].replace(/\.pdf$/i, "")}</span><span className="shrink-0 text-xs font-bold text-primary">Read</span></button>
          </li>
        ))}
      </ul>
      <DriveFileViewer items={scans} index={open} onIndexChange={setOpen} onDownload={(f) => startDownload(f[0], f[1])} where="Past papers" />
    </section>
  );
}

export default function PastPapers() {
  const [params, setParams] = useSearchParams();
  const [fullPapers, setFullPapers] = useState<any[]>([]);
  const [fullPaperSearch, setFullPaperSearch] = useState("");
  const [fullPaperExamType, setFullPaperExamType] = useState("all");
  const [fullPaperUniversity, setFullPaperUniversity] = useState("all");
  useEffect(() => {
    let active = true;
    (supabase as any).from("full_papers").select("id,title,slug,category,academic_year,exam_year,exam_type,university,school,unit,created_at,mcqs,essay_questions,short_answer_questions,long_answer_questions").eq("published", true).or("publication_destinations.cs.{past_papers},publication_destinations.cs.{full_papers}").is("deleted_at", null).order("created_at", { ascending: false }).limit(100)
      .then(({ data, error }) => { if (active && !error) setFullPapers(data || []); });
    return () => { active = false; };
  }, []);
  const view = params.get("view") === "coverage" ? "coverage" : "papers";
  const yr = [1, 2, 3, 4, 5, 6].includes(Number(params.get("year"))) ? Number(params.get("year")) : 4;
  const fullPaperTypes = useMemo(() => [...new Set(fullPapers.map((p) => String(p.exam_type || "").trim()).filter(Boolean))].sort(), [fullPapers]);
  const fullPaperUniversities = useMemo(() => [...new Set(fullPapers.map((p) => String(p.university || "").trim()).filter(Boolean))].sort(), [fullPapers]);
  const visibleFullPapers = useMemo(() => {
    const term = fullPaperSearch.trim().toLowerCase();
    return fullPapers.filter((p) =>
      (!p.academic_year || Number(p.academic_year) === Number(yr)) &&
      (fullPaperExamType === "all" || p.exam_type === fullPaperExamType) &&
      (fullPaperUniversity === "all" || p.university === fullPaperUniversity) &&
      (!term || `${p.title || ""} ${p.category || ""} ${p.unit || ""} ${p.exam_type || ""} ${p.exam_year || ""} ${p.university || ""}`.toLowerCase().includes(term))
    );
  }, [fullPapers, yr, fullPaperExamType, fullPaperUniversity, fullPaperSearch]);
  const here = useMemo(() => PAPER_NOTES.filter((p) => p.year === yr), [yr]);
  const now = trimesterOf(new Date());
  const trimParam = params.get("trim");
  const trim = trimParam === "all" || trimParam === null ? 0 : Number(trimParam);
  const unit = params.get("unit") ?? "";
  const month = Number(params.get("month")) || 0;
  const set = (patch: Record<string, string | null>) => { const next = new URLSearchParams(params); for (const [k, v] of Object.entries(patch)) { if (v === null || v === "") next.delete(k); else next.set(k, v); } setParams(next, { replace: true }); };

  useEffect(() => {
    updateMetaTags({
      title: "Medical Past Papers and CATs with Answers | Ompath Study",
      description: `${PAPER_NOTES.length} MBChB past papers (CATs and end-of-year exams) sorted by trimester and month, each with answers, plus the topics each unit's papers have asked from the course outline.`,
    });
  }, []);

  const units = useMemo(() => [...new Set(here.map((p) => p.paper.outline))], [here]);
  const coverageUnits = useMemo(() => [...new Set(PAPER_NOTES.flatMap((p) => p.paper.topics.map((t) => OWNER.get(t)).filter((o): o is string => Boolean(o))))], []);
  const months = useMemo(() => [...new Set(here.map(monthOf).filter((m): m is number => m !== null))].sort((a, b) => a - b), [here]);
  const filtered = useMemo(() => here.filter((p) => (!trim || p.paper.trimester === trim) && (!unit || p.paper.outline === unit) && (!month || monthOf(p) === month)).sort(bySitting), [here, trim, unit, month]);
  const order = [now, ...[1, 2, 3].filter((t) => t !== now)];

  const chip = (active: boolean) => `rounded-full border px-3 py-1 text-xs font-bold transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-primary"}`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
      <nav aria-label="Breadcrumb" className="text-xs font-semibold text-muted-foreground"><Link to="/" className="hover:text-primary">Home</Link> › <span className="text-foreground">Past papers</span></nav>
      <h1 className="mt-3 font-serif text-3xl font-bold text-foreground sm:text-4xl">Past papers</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        {PAPER_NOTES.length} typed-up papers (Years 4 and 6), plus the Year 1, 2 and 3 papers and CATs in the blog. Pick your year. Typed-up papers are sorted by the trimester they were sat in (Trimester 1 is September to December, 2 is January to April, 3 is May to August). Every question has an answer written for revision, not copied from the scan. It is now <strong className="text-foreground">Trimester {now}</strong>.
      </p>

      <ContentCredit />

      {fullPapers.length > 0 && (
        <section className="mt-6 rounded-2xl border border-primary/20 bg-primary/[0.03] p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div><p className="text-[11px] font-bold uppercase tracking-widest text-primary">Complete examination papers</p><h2 className="mt-1 font-serif text-xl font-bold text-foreground">Full papers with all question types</h2><p className="mt-1 text-xs text-muted-foreground">MCQs, essays, SAQs and LAQs in one paper.</p></div>
            <span className="text-xs font-semibold text-muted-foreground">{visibleFullPapers.length} matching · {fullPapers.length} published</span>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_180px_220px]">
            <input value={fullPaperSearch} onChange={(e) => setFullPaperSearch(e.target.value)} placeholder="Search title, subject, year or institution" aria-label="Search full papers" className="h-10 min-w-0 rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary" />
            <select value={fullPaperExamType} onChange={(e) => setFullPaperExamType(e.target.value)} aria-label="Filter by exam type" className="h-10 rounded-lg border border-input bg-card px-3 text-sm">
              <option value="all">All exam types</option>{fullPaperTypes.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
            <select value={fullPaperUniversity} onChange={(e) => setFullPaperUniversity(e.target.value)} aria-label="Filter by institution" className="h-10 rounded-lg border border-input bg-card px-3 text-sm">
              <option value="all">All institutions</option>{fullPaperUniversities.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          {visibleFullPapers.length ? <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {visibleFullPapers.map((p) => (
              <li key={p.id}><Link to={`/papers/${p.slug}`} className="block h-full rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50">
                <p className="text-[11px] font-bold uppercase tracking-wider text-primary">{[p.academic_year ? `Year ${p.academic_year}` : null, p.category, p.exam_type, p.exam_year, p.university].filter(Boolean).join(" · ")}</p>
                <h3 className="mt-1 text-[15px] font-bold leading-snug text-foreground">{p.title}</h3>
                <p className="mt-2 text-xs text-muted-foreground">{p.mcqs?.length || 0} MCQs · {p.essay_questions?.length || 0} essays · {p.short_answer_questions?.length || 0} SAQs · {p.long_answer_questions?.length || 0} LAQs</p>
              </Link></li>
            ))}
          </ul> : <p className="mt-4 rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">No full papers match these filters.</p>}
        </section>
      )}

      <nav aria-label="Choose your year" className="no-scrollbar -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1">
        {[1, 2, 3, 4, 5, 6].map((y) => {
          const n = PAPER_NOTES.filter((p) => p.year === y).length;
          return (
            <button key={y} type="button" onClick={() => set({ year: y === 4 ? null : String(y), trim: null, unit: null, month: null, view: null })} aria-pressed={yr === y} className={`shrink-0 ${chip(yr === y)}`}>
              Year {y}{n > 0 && <span className="ml-1 opacity-70">{n}</span>}
            </button>
          );
        })}
      </nav>

      {yr <= 3 ? <BlogPapers year={yr} /> : here.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Year {yr} papers are not on the site yet. They are being added year by year.</p>
      ) : (<>
      <BlogPaperCards year={yr} />

      <div role="tablist" className="mt-5 flex gap-2">
        <button role="tab" aria-selected={view === "papers"} onClick={() => set({ view: null })} className={chip(view === "papers")}>Papers</button>
        <button role="tab" aria-selected={view === "coverage"} onClick={() => set({ view: "coverage" })} className={chip(view === "coverage")}>Topics asked and not yet asked</button>
      </div>

      {view === "papers" ? (
        <>
          <div className="mt-5 space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2"><span className="w-20 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Trimester</span>
              <button className={chip(!trim)} onClick={() => set({ trim: "all" })}>All</button>
              {[1, 2, 3].map((t) => <button key={t} className={chip(trim === t)} onClick={() => set({ trim: String(t) })}>{t}{t === now ? " (now)" : ""}</button>)}
            </div>
            <div className="flex flex-wrap items-center gap-2"><span className="w-20 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Month</span>
              <button className={chip(!month)} onClick={() => set({ month: null })}>Any</button>
              {months.map((m) => <button key={m} className={chip(month === m)} onClick={() => set({ month: String(m) })}>{MONTHS[m - 1].slice(0, 3)}</button>)}
            </div>
            {units.length > 1 && (
              <div className="flex flex-wrap items-center gap-2"><span className="w-20 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Unit</span>
                <button className={chip(!unit)} onClick={() => set({ unit: null })}>All</button>
                {units.map((u) => <button key={u} className={chip(unit === u)} onClick={() => set({ unit: u })}>{outlineName(u)}</button>)}
              </div>
            )}
          </div>

          {filtered.length === 0 && <p className="mt-6 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No papers match these filters yet. More are being added.</p>}
          {order.map((t) => {
            const inT = filtered.filter((p) => p.paper.trimester === t);
            if (!inT.length) return null;
            return (
              <section key={t} className="mt-8">
                <h2 className="font-serif text-xl font-bold text-foreground">{TRIMESTER_LABEL[t]}{t === now && <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 align-middle font-sans text-[10px] font-bold uppercase tracking-wider text-primary">Now</span>}</h2>
                {[...new Set(inT.map((p) => p.paper.outline))].map((o) => (
                  <div key={o} className="mt-3">
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">{outlineName(o)}</p>
                    <ul className="mt-1.5 grid gap-2 sm:grid-cols-2">{inT.filter((p) => p.paper.outline === o).map((p) => <PaperCard key={p.slug} p={p} />)}</ul>
                  </div>
                ))}
              </section>
            );
          })}
          {filtered.some((p) => p.paper.trimester === null) && (
            <section className="mt-8">
              <h2 className="font-serif text-xl font-bold text-foreground">Undated papers</h2>
              <p className="mt-1 text-xs text-muted-foreground">These papers carry no date. They are filed here until the sitting is confirmed.</p>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">{filtered.filter((p) => p.paper.trimester === null).map((p) => <PaperCard key={p.slug} p={p} />)}</ul>
            </section>
          )}
        </>
      ) : (
        <Coverage unit={unit || coverageUnits[0]} units={coverageUnits} setUnit={(u) => set({ unit: u })} chip={chip} />
      )}
      <details className="mt-8 rounded-xl border border-border bg-card p-4">
        <summary className="cursor-pointer list-none font-serif text-lg font-bold text-foreground">Original scanned files for Year {yr}</summary>
        <ScanLibrary year={yr} />
      </details>
      </>)}
    </div>
  );
}

type YearPaper = { id: string; title: string; slug: string | null; category: string; content_type: string | null; exam_year: string | null; created_at: string; href: string; question_count?: number; source: "article" | "mcq" };
type ExamCatalogPaper = { id: string; title: string; slug: string | null; category: string; created_at: string; question_count: number; kind: string; exam_year: string | null; university: string | null };
/** Published written papers and timed MCQ past papers, grouped by unit. */
function BlogPaperCards({ year }: { year: number }) {
  const [rows, setRows] = useState<YearPaper[] | null>(null);
  useEffect(() => {
    let on = true;
    const load = async () => {
      const [articleResult, examResult] = await Promise.all([
        (supabase as any).from("articles").select("id,title,slug,category,content_type,exam_year,created_at").eq("published", true).is("deleted_at", null).eq("content_kind", "past_paper").ilike("category", `Year ${year}:%`).order("created_at", { ascending: false }).limit(200),
        (supabase as any).rpc("exam_catalog", undefined, { get: true }),
      ]);
      if (!on) return;
      const articles: YearPaper[] = ((articleResult.data ?? []) as Omit<YearPaper, "href" | "source">[]).map((p) => ({ ...p, href: buildBlogPath(p as any), source: "article" }));
      const mcqPapers: YearPaper[] = ((examResult.data ?? []) as ExamCatalogPaper[])
        .filter((p) => p.kind === "past_paper" && p.category.toLowerCase().startsWith(`year ${year}:`) && p.question_count > 0)
        .map((p) => ({ id: p.id, title: p.title, slug: p.slug, category: p.category, content_type: "Past Paper", exam_year: p.exam_year, created_at: p.created_at, href: `/mcqs/${(p.slug || "").trim() || p.id}?view=mcq`, question_count: p.question_count, source: "mcq" }));
      const unique = new Map<string, YearPaper>();
      for (const p of [...articles, ...mcqPapers]) unique.set(p.id, p);
      setRows([...unique.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)));
    };
    void load().catch(() => { if (on) setRows([]); });
    return () => { on = false; };
  }, [year]);
  const groups = useMemo(() => {
    const m = new Map<string, YearPaper[]>();
    for (const r of rows ?? []) { const k = getCategoryDisplayName(r.category); m.set(k, [...(m.get(k) ?? []), r]); }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [rows]);
  if (!rows?.length) return null;
  return (
    <section className="mt-6" aria-label={`Year ${year} papers`}>
      <h2 className="font-serif text-xl font-bold text-foreground">Year {year} papers and CATs <span className="text-sm font-normal text-muted-foreground">({rows.length})</span></h2>
      <div className="mt-4 space-y-6">
        {groups.map(([unit, list]) => (
          <div key={unit}>
            <div className="mb-2 flex items-center gap-3"><h3 className="text-sm font-bold uppercase tracking-wider text-primary">{unit}</h3><div className="h-px flex-1 bg-border" /></div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {list.map((p) => (
                <Link key={p.id} to={p.href} className="group flex items-start gap-3 rounded-xl border border-border bg-card p-3.5 transition-colors hover:border-primary/50">
                  <span className={`mt-0.5 shrink-0 rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${p.source === "mcq" ? "bg-amber-500/15 text-amber-700 dark:text-amber-400" : p.content_type === "CAT" ? "bg-amber-500/15 text-amber-700 dark:text-amber-400" : "bg-primary/10 text-primary"}`}>{p.source === "mcq" ? "Past paper" : p.content_type === "CAT" ? "CAT" : "Exam"}</span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold leading-snug text-foreground group-hover:text-primary">{p.title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{[p.exam_year, p.question_count ? `${p.question_count} MCQs` : ""].filter(Boolean).join(" · ")}</span></span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Years 1 to 3: the papers and CATs are blog articles, so this sends you straight to them. */
function BlogPapers({ year }: { year: number }) {
  const y = encodeURIComponent(`Year ${year}`);
  const tile = "rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50";
  return (
    <section className="mt-6">
      <BlogPaperCards year={year} />
      <h2 className="mt-8 font-serif text-xl font-bold text-foreground">Year {year} past papers and CATs</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">These are in the Year {year} blog, with the questions and answers set out as articles.</p>
      {year === 3 ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[1, 2, 3].map((sem) => (
            <div key={sem} className={tile}>
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">Semester {sem}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link to={`/blog?year=${y}&sem=${sem}&resource=exam`} className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground hover:bg-primary/90">Past papers</Link>
                <Link to={`/blog?year=${y}&sem=${sem}&resource=cat`} className="rounded-full border border-primary/40 bg-primary/5 px-3 py-1 text-xs font-bold text-primary hover:bg-primary/10">CATs</Link>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Link to={`/blog?year=${y}&q=past%20paper`} className={tile}><p className="text-sm font-bold text-foreground">Year {year} past papers</p><p className="mt-0.5 text-xs text-muted-foreground">End-of-year and supplementary papers</p></Link>
          <Link to={`/blog?year=${y}&q=CAT`} className={tile}><p className="text-sm font-bold text-foreground">Year {year} CATs</p><p className="mt-0.5 text-xs text-muted-foreground">Continuous assessment tests</p></Link>
        </div>
      )}
      <p className="mt-4 text-xs text-muted-foreground">Looking for something else for Year {year}? <Link to={`/blog?year=${y}`} className="font-bold text-primary hover:underline">Open the whole Year {year} blog</Link>.</p>
    </section>
  );
}

function Coverage({ unit, units, setUnit, chip }: { unit: string; units: string[]; setUnit: (u: string) => void; chip: (a: boolean) => string }) {
  const outline = COURSE_OUTLINES.find((o) => o.id === unit);
  const papers = papersTouching(unit).sort(bySitting);
  const asked = useMemo(() => {
    const map = new Map<string, PaperNote[]>();
    for (const p of papers) for (const id of p.paper.topics) map.set(id, [...(map.get(id) ?? []), p]);
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit]);
  if (!outline) return null;
  const sections = outline.sections.map((s) => ({ ...s, items: s.items.filter((i) => !/\bCAT\b|assessment|revision|examination/i.test(i.title)) }));
  const all = sections.flatMap((s) => s.items);
  const hit = all.filter((i) => asked.has(i.id)).length;

  return (
    <div className="mt-5">
      {units.length > 1 && <div className="flex flex-wrap gap-2">{units.map((u) => <button key={u} className={chip(u === unit)} onClick={() => setUnit(u)}>{outlineName(u)}</button>)}</div>}
      <h2 className="mt-5 font-serif text-2xl font-bold text-foreground">{outline.department}: what the papers have asked</h2>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        {papers.length} paper{papers.length === 1 ? "" : "s"} on the site cover <strong className="text-foreground">{hit} of {all.length}</strong> topics in the course outline. Read the topics that have never been asked as well, because the exam can come from anywhere in the outline.
      </p>
      <div className="mt-2 h-2 max-w-md overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((hit / Math.max(1, all.length)) * 100)}%` }} /></div>

      {sections.map((s) => (
        <section key={s.id} className="mt-6">
          <h3 className="text-[13px] font-bold text-foreground">{s.title}</h3>
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-card">
            {s.items.map((i) => {
              const list = asked.get(i.id) ?? [];
              return (
                <li key={i.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3.5 py-2.5">
                  {list.length ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Asked" /> : <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-label="Not asked yet" />}
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-semibold ${list.length ? "text-foreground" : "text-muted-foreground"}`}>{i.title}{i.week ? <span className="ml-2 text-[11px] font-medium text-muted-foreground">{i.week}</span> : null}</p>
                    {list.length > 0 ? (
                      <p className="mt-0.5 flex flex-wrap gap-x-3 text-[11px]">{list.map((p) => <Link key={p.slug} to={`/notes/${p.slug}`} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"><FileText className="h-3 w-3" />{p.paper.satLabel}</Link>)}</p>
                    ) : <p className="mt-0.5 text-[11px] text-muted-foreground">Not asked in the papers on the site yet. Study it anyway.</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
