import { useCampusPlan } from "@/lib/campus";
import { useAllYears, useMyYear } from "@/hooks/useMyYear";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import PageBand from "@/components/PageBand";
import ExamCover from "@/components/ExamCover";
import PictureRow, { CountTabs, MoreButton, rowGrid } from "@/components/PictureRow";
import { usePictures } from "@/lib/pictures";
import { siteRpc } from "@/lib/site-data";
import { supabase } from "@/integrations/supabase/client";
import { updateMetaTags } from "@/lib/seo";
import { isPublicMcqSet } from "@/lib/content-policy";
import { examUnit, examYear, isTimedExamKind, isWeekly, setPath, shortTitle, weeklyDate, type CatalogRow } from "@/lib/examMeta";

const YEARS = [1, 2, 3, 4, 5, 6];
const DAY = 86_400_000;

type Progress = { pct: number; at: number } | { live: true } | null;

/** What this device remembers about a set: a finished attempt (exam or practice) or an unfinished exam session. */
function progressOf(id: string): Progress {
  try {
    const done = localStorage.getItem(`exam_result_${id}`);
    if (done) { const j = JSON.parse(done); const total = Number(j.total) || 0; if (total) return { pct: Math.round((Number(j.score) / total) * 100), at: Number(j.submittedAt || j.at) || 0 }; }
    if (localStorage.getItem(`exam_session_${id}`)) return { live: true };
  } catch { /* storage blocked */ }
  return null;
}

function useCatalog() {
  const [rows, setRows] = useState<CatalogRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    siteRpc<CatalogRow>("exam_catalog").then((d) => (d ? { data: d, error: null } : (supabase as any).rpc("exam_catalog", undefined, { get: true }))).then(({ data, error }: { data: CatalogRow[] | null; error: unknown }) => {
      if (!live) return;
      if (error || !data) { setFailed(true); setRows([]); return; }
      setRows(data.filter(isPublicMcqSet).filter((r) => r.question_count > 0));
    });
    return () => { live = false; };
  }, []);
  return { rows, failed };
}

function detail(row: CatalogRow, all: boolean, plan: boolean) {
  const progress = progressOf(row.id), name = shortTitle(row.title, row.category), unit = examUnit(row.category), date = isWeekly(row.title, row.category) ? weeklyDate(row.title) : null, year = examYear(row.category, row.title);
  const what = isWeekly(row.title, row.category) ? `Weekly exam${date ? `, ${date}` : ""}` : row.kind === "past_paper" ? "Past paper" : plan ? "Unit exam" : "Subject exam";
  return <>
    {[what, all && plan && year ? `Year ${year}` : "", !name.startsWith(unit) ? unit : "", /^(?:19|20)\d\d/.test(String(row.exam_year)) ? row.exam_year : "", `${row.question_count} questions in ${row.question_count} minutes`].filter(Boolean).join(" · ")}
    {progress && <> · <span className={`font-semibold ${"live" in progress ? "text-primary" : progress.pct >= 50 ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>{"live" in progress ? "Not finished" : `You got ${progress.pct}%`}</span></>}
  </>;
}

/** /exams: every timed exam, this week's first. Practice question banks are on /mcqs. */
export default function Exams() {
  const pictures = usePictures("mcq");
  const [params, setParams] = useSearchParams();
  const { rows, failed } = useCatalog();
  const [fullPapers, setFullPapers] = useState<any[]>([]);
  useEffect(() => {
    let live = true;
    const columns = "id,title,slug,category,academic_year,exam_year,exam_type,created_at,mcqs,essay_questions,short_answer_questions,long_answer_questions,duration_minutes";
    (supabase as any).from("full_papers").select(columns).eq("published", true).contains("publication_destinations", ["exam_center"]).is("deleted_at", null).order("created_at", { ascending: false }).limit(100)
      .then(({ data, error }: { data: any[] | null; error: unknown }) => { if (live && !error) setFullPapers(data || []); });
    return () => { live = false; };
  }, []);
  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | "weekly" | "past_paper">("all");
  const [unit, setUnit] = useState<string | null>(null);
  const [visible, setVisible] = useState(12);
  const { year: selectedYear } = useMyYear();
  const [allYearsMode] = useAllYears();
  const mine = allYearsMode ? null : selectedYear;
  const plan = useCampusPlan();
  const yp = plan ? params.get("year") : null;
  const year = mine ?? (yp === "all" ? null : Number(/([0-9])/.exec(yp || "")?.[1]) || (yp ? null : mine));   // no choice made yet: show the learner's own year

  useEffect(() => {
    updateMetaTags({ title: "Timed medical exams with marked answers", description: "Timed medical exams for health students: a new weekly exam for every subject, subject exams and past papers, scored with answers and explanations." });
  }, []);
  useEffect(() => { setVisible(18); setUnit(null); setType("all"); }, [year]);

  const pool = useMemo(() => {
    const unique = new Map<string, any>();
    for (const row of rows || []) {
      if (!isTimedExamKind(row.kind)) continue;
      const prior = unique.get(row.id);
      if (!prior || row.kind === "exam") unique.set(row.id, row);
    }
    return [...unique.values()];
  }, [rows]);
  const yearCounts = useMemo(() => { const c: Record<number, number> = {}; for (const r of pool) { const y = examYear(r.category, r.title); if (y) c[y] = (c[y] || 0) + 1; } return c; }, [pool]);
  const inYear = useMemo(() => (year ? pool.filter((r) => examYear(r.category, r.title) === year) : pool), [pool, year]);
  const units = useMemo(() => { const n = new Map<string, number>(); for (const r of inYear) { const u = examUnit(r.category); n.set(u, (n.get(u) || 0) + 1); } return [...n.entries()].sort((a, b) => b[1] - a[1]); }, [inYear]);
  const list = useMemo(() => {
    const needles = q.toLowerCase().split(/\s+/).filter(Boolean);
    return inYear.filter((r) => (type === "all" || (type === "weekly" ? isWeekly(r.title, r.category) : r.kind === "past_paper")) && (!unit || examUnit(r.category) === unit)
      && needles.every((w) => `${shortTitle(r.title, r.category)} ${r.title} ${examUnit(r.category)}`.toLowerCase().includes(w)));
  }, [inYear, q, type, unit]);
  const thisWeek = useMemo(() => (q || unit || type !== "all" ? [] : inYear.filter((r) => isWeekly(r.title, r.category) && Date.now() - Date.parse(r.created_at) < 8 * DAY).slice(0, 6)), [inYear, q, unit, type]);
  const featuredIds = new Set(thisWeek.map((r) => r.id));
  const rest = list.filter((r) => !featuredIds.has(r.id));
  const fullPaperList = useMemo(() => {
    const term = q.trim().toLowerCase();
    return fullPapers.filter((p) => (!year || Number(p.academic_year) === year) &&
      (!unit || String(p.category || "").replace(/^Year\s*\d+\s*:\s*/i, "").trim() === unit) &&
      (!term || `${p.title || ""} ${p.category || ""} ${p.exam_type || ""} ${p.exam_year || ""}`.toLowerCase().includes(term)));
  }, [fullPapers, year, unit, q]);
  const loading = rows === null;

  const setYear = (y: number | null) => { const next = new URLSearchParams(params); next.set("year", y ? `Year ${y}` : "all"); setParams(next, { replace: true }); };
  const weekly = inYear.filter((r) => isWeekly(r.title, r.category)).length, past = inYear.filter((r) => r.kind === "past_paper").length;
  const row = (r: CatalogRow) => <li key={r.id} className="min-w-0"><PictureRow to={setPath(r)} title={shortTitle(r.title, r.category)} picture={pictures?.(r.id) ?? null} iconFrom={`${examUnit(r.category)} ${r.title}`} detail={detail(r, plan && !year, plan)} cover={<ExamCover kind={isWeekly(r.title, r.category) ? "Weekly" : r.kind === "past_paper" ? "Past paper" : "Exam"} year={r.exam_year} questions={r.question_count} minutes={r.question_count} level={plan && examYear(r.category, r.title) ? `Year ${examYear(r.category, r.title)}` : undefined} />} /></li>;
  const h2 = "font-serif text-2xl font-bold";
  const n = (c: number, one: string) => `${c} ${one}${c === 1 ? "" : "s"}`;

  return (
    <main>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Timed exams" }]}
        title="Timed exams"
        lead={`A new exam for each ${plan ? "unit" : "subject"} every week, plus past papers. You get a score, then every answer explained.`}
        search={{ value: q, onChange: setQ, placeholder: `Search a ${plan ? "unit" : "subject"}, for example pathology` }}
        tabs={mine ? undefined : [{ value: null, label: "All years", count: pool.length || undefined }, ...YEARS.map((y) => ({ value: y, label: `Year ${y}`, count: yearCounts[y] || undefined }))]} tab={year} onTab={setYear}
        aside={<Link to="/friend-zone" className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:border-white hover:bg-white/10">Challenge a friend</Link>}
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        {loading ? (
          <div className={rowGrid} aria-busy="true" aria-label="Loading">{Array.from({ length: 8 }, (_, i) => <div key={i} className="flex items-center gap-3.5 border-b border-border py-3"><span className="h-14 w-14 animate-pulse rounded-lg bg-muted" /><span className="h-4 flex-1 animate-pulse rounded bg-muted" /></div>)}</div>
        ) : failed ? (
          <p role="alert">The exams could not be loaded. <button type="button" onClick={() => window.location.reload()} className="font-bold text-primary underline">Try again</button></p>
        ) : (
          <>
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <CountTabs label="Type" value={type} onChange={setType} tabs={[{ value: "all", label: "All", count: inYear.length }, { value: "weekly", label: "Weekly", count: weekly }, { value: "past_paper", label: "Past papers", count: past }]} />
              {units.length > 1 && <select value={unit || ""} onChange={(e) => setUnit(e.target.value || null)} aria-label="Unit" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm sm:w-72"><option value="">All subjects</option>{units.map(([u, c]) => <option key={u} value={u}>{u} ({c})</option>)}</select>}
            </div>
            <div className="space-y-12">
              {thisWeek.length > 0 && <section><h2 className={h2}>This week</h2><ul className={`mt-1 ${rowGrid}`}>{thisWeek.map(row)}</ul></section>}
              {type !== "weekly" && fullPaperList.length > 0 && (
                <section>
                  <h2 className={h2}>Full papers <span className="font-sans text-base font-normal text-muted-foreground">{fullPaperList.length}</span></h2>
                  <ul className={`mt-1 ${rowGrid}`}>
                    {fullPaperList.slice(0, visible).map((p) => <li key={p.id} className="min-w-0"><PictureRow to={`/papers/${p.slug}`} title={shortTitle(p.title, p.category || "")} cover={<ExamCover kind={p.exam_type || "Full paper"} year={p.exam_year} questions={(p.mcqs?.length || 0) + (p.essay_questions?.length || 0) + (p.short_answer_questions?.length || 0) + (p.long_answer_questions?.length || 0)} minutes={p.duration_minutes || undefined} />} iconFrom={`${p.category} ${p.title}`} detail={[p.academic_year ? `Year ${p.academic_year}` : "", p.exam_type, p.exam_year, p.mcqs?.length ? n(p.mcqs.length, "MCQ") : "", n((p.essay_questions?.length || 0) + (p.short_answer_questions?.length || 0) + (p.long_answer_questions?.length || 0), "written question")].filter(Boolean).join(" · ")} /></li>)}
                  </ul>
                </section>
              )}
              {rest.length > 0 && (
                <section>
                  <h2 className={h2}>{type === "weekly" ? "Weekly exams" : type === "past_paper" ? "Past papers" : "All exams"} <span className="font-sans text-base font-normal text-muted-foreground">{rest.length}</span></h2>
                  <ul className={`mt-1 ${rowGrid}`}>{rest.slice(0, visible).map(row)}</ul>
                  <MoreButton left={rest.length - visible} onClick={() => setVisible((v) => v + 30)} />
                </section>
              )}
              {!rest.length && !thisWeek.length && !fullPaperList.length && (
                <section className="py-8 text-center">
                  <h2 className={h2}>{year && !q ? `No timed exams for Year ${year} yet` : "Nothing matches"}</h2>
                  <p className="mx-auto mt-1 max-w-md text-muted-foreground">{year && !q ? "New exams are written every Friday from the notes in each unit." : "Try a shorter word."}</p>
                  <button type="button" onClick={() => { setQ(""); setUnit(null); setType("all"); if (!mine) setYear(null); }} className="mt-5 rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">{mine ? "Clear filters" : "Show every exam"}</button>
                </section>
              )}
              <p className="border-t border-border pt-6 text-muted-foreground">No timer wanted? <Link to="/mcqs" className="font-semibold text-primary hover:underline">Practise the MCQ banks</Link> and see each answer straight away.</p>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
