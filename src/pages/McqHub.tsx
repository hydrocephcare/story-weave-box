import { useCampusPlan } from "@/lib/campus";
import { useEffect, useMemo, useState } from "react";
import FriendZoneTeaser from "@/components/FriendZoneTeaser";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, RotateCcw, Target, Timer } from "lucide-react";
import { cleanTitle } from "@/components/NoteRow";
import McqTopicList from "@/components/McqTopicList";
import PageBand from "@/components/PageBand";
import { iconFor } from "@/components/UnitTile";
import { unitLabel } from "@/lib/unitGroups";
import LoadMoreButton from "@/components/LoadMoreButton";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { updateMetaTags } from "@/lib/seo";
import { isPublicMcqSet } from "@/lib/content-policy";
import { catalogRowMatchesYear, examUnit, examYear, preferredMcqCatalogRow, sameExamUnit, type CatalogRow } from "@/lib/examMeta";
import { siteRpc } from "@/lib/site-data";
import { useScopedYear } from "@/hooks/useMyYear";
import { useCurrentUnit } from "@/hooks/useCurrentUnit";

const YEARS = [1, 2, 3, 4, 5, 6];

let mcqCatalogCache: { rows: CatalogRow[]; expiresAt: number } | null = null;
let mcqCatalogRequest: Promise<CatalogRow[]> | null = null;

function loadMcqCatalog(): Promise<CatalogRow[]> {
  if (mcqCatalogCache && mcqCatalogCache.expiresAt > Date.now()) return Promise.resolve(mcqCatalogCache.rows);
  if (mcqCatalogRequest) return mcqCatalogRequest;
  const request = siteRpc<CatalogRow>("exam_catalog").then((d) => (d ? { data: d, error: null } : (supabase as any).rpc("exam_catalog", undefined, { get: true }))).then(({ data, error }: { data: CatalogRow[] | null; error: unknown }) => {
    if (error) throw error;
    const eligible = (data || []).filter(isPublicMcqSet).filter((r) => r.question_count > 0);
    const unique = new Map<string, CatalogRow>();
    for (const row of eligible) unique.set(row.id, preferredMcqCatalogRow(unique.get(row.id), row));
    const rows = [...unique.values()];
    mcqCatalogCache = { rows, expiresAt: Date.now() + 5 * 60 * 1000 };
    return rows;
  }).finally(() => { if (mcqCatalogRequest === request) mcqCatalogRequest = null; });
  mcqCatalogRequest = request;
  return request;
}

/** One naming rule for banks: "Topic: MCQs". The list shows the topic, sorted A to Z within its unit. */
const topicOf = (title: string, _category?: string) => cleanTitle(title).replace(/\s*[:—–-]?\s*MCQs?$/i, "").trim();
type Attempt = { pct: number; at: number };
const attempt = (id: string): Attempt | null => {
  try { const j = JSON.parse(localStorage.getItem(`mcq_practice_${id}`) || "null"); return j && Number(j.total) ? { pct: Math.round((Number(j.score) / Number(j.total)) * 100), at: Number(j.at) || 0 } : null; } catch { return null; }
};
const setPath = (r: CatalogRow) => `/mcqs/${(r.slug || "").trim() || r.id}`;
const PAGE = 30;

/** The MCQ library: browse by year, open a unit folder, pick a bank. Reads like the notes library, not like the exam hall. */
export default function McqHub() {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<CatalogRow[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [q, setQ] = useState("");
  const [undoneOnly, setUndoneOnly] = useState(false);
  const [visible, setVisible] = useState(PAGE);
  const [kindFilter, setKindFilter] = useState<"all" | "cat" | "past_paper" | "topic">("all");
  const { year: myYear, ready: yearReady } = useScopedYear();
  const [currentUnit, setCurrentUnit] = useCurrentUnit();
  // a student who has chosen a year sees that year's banks only; everyone else can browse any year
  const plan = useCampusPlan(), word = plan ? "unit" : "subject";
  const year = !plan ? null : myYear ?? (Number(/(\d)/.exec(params.get("year") || "")?.[1]) || null);
  const unit = params.get("unit") || currentUnit || null;

  useEffect(() => {
    updateMetaTags({ title: "MCQ Library", description: "Practise multiple-choice questions by subject for medical, nursing and other health students, with an explanation for every answer." });
    let live = true;
    void loadMcqCatalog().then((data) => { if (live) setRows(data); }).catch(() => { if (live) { setRows([]); setLoadError(true); } });
    return () => { live = false; };
  }, []);

  const go = (next: { year?: number | null; unit?: string | null }) => {
    const p = new URLSearchParams(params);
    if ("year" in next) { if (next.year) p.set("year", `Year ${next.year}`); else p.delete("year"); p.delete("unit"); setCurrentUnit(null); }
    if ("unit" in next) { if (next.unit) { p.set("unit", next.unit); setCurrentUnit(next.unit); } else { p.delete("unit"); setCurrentUnit(null); } }
    setParams(p);
  };

  const all = rows || [];
  const byTopic = params.get("view") === "topics";
  const setView = (topics: boolean) => { const p = new URLSearchParams(params); if (topics) p.set("view", "topics"); else p.delete("view"); setParams(p, { replace: true }); };
  const inYear = useMemo(() => (year ? all.filter((r) => catalogRowMatchesYear(r, year)) : all), [all, year]);
  const isCat = (r: CatalogRow) => /\bCAT\b|continuous assessment|class test/i.test(r.title);
  const inUnit = useMemo(() => unit ? inYear.filter((r) => unitLabel(r.category).toLowerCase() === unitLabel(unit).toLowerCase() || sameExamUnit(examUnit(r.category), unit)) : inYear, [inYear, unit]);
  const bucketFor = (r: CatalogRow): "cat" | "past_paper" | "topic" => isCat(r) ? "cat" : r.kind === "past_paper" ? "past_paper" : "topic";
  const matchesKind = (r: CatalogRow) => kindFilter === "all" || bucketFor(r) === kindFilter;
  const typed = useMemo(() => inUnit.filter(matchesKind), [inUnit, kindFilter]);
  const attempts = useMemo(() => { const m = new Map<string, Attempt>(); for (const r of rows || []) { const a = attempt(r.id); if (a) m.set(r.id, a); } return m; }, [rows]);
  const folders = useMemo(() => {
    const m = new Map<string, { sets: number; questions: number; done: number }>();
    for (const r of inYear) { const u = unitLabel(r.category); const f = m.get(u) || { sets: 0, questions: 0, done: 0 }; f.sets++; f.questions += r.question_count; if (attempts.has(r.id)) f.done++; m.set(u, f); }
    return [...m.entries()].sort((a, b) => b[1].questions - a[1].questions);
  }, [inYear, attempts]);
  const lastDone = useMemo(() => inYear.filter((r) => attempts.has(r.id)).sort((a, b) => attempts.get(b.id)!.at - attempts.get(a.id)!.at).slice(0, 3), [inYear, attempts]);
  const needles = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = useMemo(() => typed.filter((r) => (needles.length > 0 || !!unit) && needles.every((w) => `${r.title} ${examUnit(r.category)}`.toLowerCase().includes(w))).sort((a, b) => topicOf(a.title, a.category).localeCompare(topicOf(b.title, b.category), undefined, { sensitivity: "base", numeric: true })), [typed, unit, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const yearCount = (y: number) => all.filter((r) => catalogRowMatchesYear(r, y)).length;
  const loading = rows === null || !yearReady;
  const retryCatalog = () => {
    setRows(null);
    setLoadError(false);
    void loadMcqCatalog().then(setRows).catch(() => { setRows([]); setLoadError(true); });
  };
  useEffect(() => { setVisible(PAGE); }, [unit, year, q, kindFilter, undoneOnly]);
  const shown = undoneOnly ? list.filter((r) => !attempts.has(r.id)) : list;
  const questionTotal = inUnit.reduce((n, r) => n + r.question_count, 0);
  const showList = needles.length > 0 || !!unit;

  return (
    <div className="min-h-screen bg-background">
      <PageBand
        crumbs={year || unit ? [{ label: "MCQs", to: "/mcqs" }, ...(year ? [{ label: `Year ${year}`, to: unit ? `/mcqs?year=${encodeURIComponent(`Year ${year}`)}` : undefined }] : []), ...(unit ? [{ label: unitLabel(unit) }] : [])] : undefined}
        title={unit ? `${unitLabel(unit)} MCQs` : year ? `Year ${year} MCQs` : "MCQ banks"}
        lead={loading || loadError ? "Answer a question and the explanation opens under it." : `${questionTotal.toLocaleString()} questions in ${inUnit.length.toLocaleString()} sets. The explanation opens as soon as you answer.`}
        search={{ value: q, onChange: setQ, placeholder: unit ? `Search ${unitLabel(unit)} sets` : "Search a topic, for example cardiology" }}
        tabs={myYear ? undefined : [{ value: null, label: "All years" }, ...YEARS.map((y) => ({ value: y, label: `Year ${y}`, count: rows === null ? "…" : loadError ? "—" : yearCount(y) }))]}
        tab={year}
        onTab={(y) => go({ year: y })}
      />

      <div className="mx-auto max-w-6xl px-5 py-8 sm:py-10">
        {loading ? (
          <div className="grid gap-x-12 gap-y-4 md:grid-cols-2">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />)}</div>
        ) : loadError ? (
          <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-8 text-center">
            <h2 className="font-serif text-xl font-bold">The MCQ catalogue could not be loaded</h2>
            <p className="mx-auto mt-2 max-w-lg text-[15px] leading-relaxed text-muted-foreground">Your question banks have not been removed. The catalogue is temporarily unavailable, so counts are hidden rather than shown as zero.</p>
            <button type="button" onClick={retryCatalog} className="mt-4 h-11 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground">Try again</button>
          </div>
        ) : showList ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-x-6 border-b-2 border-foreground">
              <div className="flex gap-5 overflow-x-auto" style={{ scrollbarWidth: "none" }} role="group" aria-label="Kind of set">
                {([["all", "All sets"], ["topic", "By topic"], ["cat", "CATs"], ["past_paper", "Past papers"]] as const).map(([value, label]) => {
                  const count = value === "all" ? inUnit.length : inUnit.filter((r) => bucketFor(r) === value).length;
                  if (!count && value !== "all") return null;
                  return <button key={value} type="button" aria-pressed={kindFilter === value} onClick={() => setKindFilter(value)} className={cn("-mb-0.5 shrink-0 border-b-[3px] pb-2.5 text-[15px] font-semibold", kindFilter === value ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{label} <span className="font-normal opacity-70">{count}</span></button>;
                })}
              </div>
              {attempts.size > 0 && <label className="flex cursor-pointer items-center gap-2 pb-2.5 text-sm font-semibold text-muted-foreground"><input type="checkbox" checked={undoneOnly} onChange={(e) => setUndoneOnly(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" /> Not done yet</label>}
            </div>
            {kindFilter === "topic" && unit && !needles.length && !undoneOnly && shown.length > 0 ? <McqTopicList key={unit} sets={shown} nameOf={(r) => topicOf(r.title, r.category)} pathOf={setPath} all /> : shown.length === 0 ? <p className="py-14 text-center text-[15px] text-muted-foreground">{undoneOnly && list.length ? "You have done every set here." : "Nothing matches. Try a shorter search or another kind."}</p> : (
              <ul>
                {shown.slice(0, visible).map((r) => {
                  const a = attempts.get(r.id); const y = examYear(r.category, r.title);
                  return (
                    <li key={r.id} className="border-b border-border/70">
                      <Link to={setPath(r)} className="group flex items-center gap-4 py-3.5 sm:gap-6">
                        <span className="w-12 shrink-0 text-right leading-none"><span className="block font-serif text-2xl font-bold tabular-nums">{r.question_count}</span><span className="mt-0.5 block text-[11px] text-muted-foreground">MCQs</span></span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-base font-semibold leading-snug group-hover:text-primary">{topicOf(r.title, r.category)}</span>
                          <span className="mt-0.5 block text-[13px] text-muted-foreground">{[bucketFor(r) === "past_paper" ? "Past paper" : bucketFor(r) === "cat" ? "CAT" : "", unit ? "" : unitLabel(r.category), plan && !year && y ? `Year ${y}` : ""].filter(Boolean).join(" · ") || "Topic practice"}</span>
                        </span>
                        {a ? <span className={cn("shrink-0 text-sm font-bold tabular-nums", a.pct >= 60 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")}>{a.pct}%</span> : <span className="hidden shrink-0 text-sm font-bold text-primary sm:block">Start</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            {shown.length > visible && !(kindFilter === "topic" && unit && !needles.length && !undoneOnly) && <LoadMoreButton onMore={() => setVisible((n) => n + PAGE)} className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-border text-sm font-bold hover:bg-muted">Show more sets <span className="font-normal text-muted-foreground">{shown.length - visible} left</span><ChevronDown className="h-4 w-4" aria-hidden /></LoadMoreButton>}
          </>
        ) : folders.length === 0 ? (
          <div className="py-14 text-center">
            <h2 className="font-serif text-xl font-bold">No MCQs{year ? ` for Year ${year}` : ""} yet</h2>
            <p className="mt-1 text-[15px] text-muted-foreground">Sets are added as notes are published.</p>
            <button type="button" onClick={() => go({ year: null })} className="mt-4 h-11 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground">See all years</button>
          </div>
        ) : (
          <>
            <div className="grid overflow-hidden rounded-xl bg-primary/10 sm:grid-cols-3">
              {([["/smart-practice", Target, "Ten picked for you", `From your weak ${word}s and mistakes`], ["/exams", Timer, "Sit a timed exam", "A full paper against the clock"], ["/mistakes", RotateCcw, "Redo your mistakes", "Every question you got wrong"]] as const).map(([to, Icon, label, detail], i) => (
                <Link key={to} to={to} className={cn("flex items-center gap-4 p-5 transition-colors hover:bg-primary/10", i > 0 && "border-t border-primary/15 sm:border-l sm:border-t-0")}><Icon className="h-7 w-7 shrink-0 text-primary" aria-hidden /><span><span className="block text-base font-bold">{label}</span><span className="block text-[13px] text-muted-foreground">{detail}</span></span></Link>
              ))}
            </div>

            {lastDone.length > 0 && (
              <section className="mt-10" aria-labelledby="mcq-last">
                <h2 id="mcq-last" className="font-serif text-xl font-bold">Your last sets</h2>
                <ul className="mt-2 border-t border-border">{lastDone.map((r) => { const a = attempts.get(r.id)!; return <li key={r.id} className="border-b border-border/70"><Link to={setPath(r)} className="flex items-center gap-4 py-3 hover:text-primary"><span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{topicOf(r.title, r.category)}</span><span className="shrink-0 text-sm font-bold tabular-nums">{a.pct}%</span><span className="shrink-0 text-sm font-bold text-primary">Try again</span></Link></li>; })}</ul>
              </section>
            )}

            <section className="mt-10" aria-labelledby="mcq-units">
              <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 border-b border-border">
                <h2 id="mcq-units" className="pb-2.5 font-serif text-2xl font-bold tracking-tight">{byTopic ? (year ? `Year ${year} topics` : plan ? "Topics by year" : "Topics") : `Choose a ${word}`}</h2>
                <div className="flex gap-6" role="group" aria-label="Arrange by">{([[false, `By ${word}`], [true, "By topic"]] as const).map(([v, label]) => <button key={label} type="button" aria-pressed={byTopic === v} onClick={() => setView(v)} className={cn("-mb-px border-b-[3px] pb-2.5 text-base font-bold", byTopic === v ? "border-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{label}</button>)}</div>
              </div>
              {byTopic && plan && !year && <div className="mt-5"><p className="text-base text-muted-foreground">Each year has its own topics. Choose yours.</p><div className="mt-3 flex flex-wrap gap-3">{YEARS.filter((y) => yearCount(y) > 0).map((y) => <button key={y} type="button" onClick={() => go({ year: y })} className="min-h-11 rounded-xl border border-border px-5 text-base font-bold hover:border-primary hover:text-primary">Year {y}</button>)}</div></div>}
              {byTopic && (year || !plan) && folders.map(([name]) => { const sets = inYear.filter((r) => unitLabel(r.category) === name && bucketFor(r) === "topic"); return sets.length ? <McqTopicList key={`${year}-${name}`} heading={name} sets={sets} nameOf={(r) => topicOf(r.title, r.category)} pathOf={setPath} /> : null; })}
              {!byTopic && <ul className="mt-2 grid gap-x-12 md:grid-cols-2">
                {folders.map(([name, f]) => {
                  const Icon = iconFor(name), pct = Math.round((f.done / f.sets) * 100);
                  return (
                    <li key={name} className="border-b border-border/70">
                      <button type="button" onClick={() => { go({ unit: name }); window.scrollTo({ top: 0 }); }} className="group flex w-full items-center gap-4 py-3.5 text-left">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-6 w-6" aria-hidden /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-base font-bold leading-snug group-hover:text-primary">{name}</span>
                          <span className="mt-0.5 block text-[13px] text-muted-foreground">{f.questions.toLocaleString()} questions in {f.sets} {f.sets === 1 ? "set" : "sets"}</span>
                          {f.done > 0 && <span className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground"><span className="h-1.5 w-28 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(4, pct)}%` }} /></span>{pct === 100 ? <><Check className="h-3.5 w-3.5 text-primary" aria-hidden /> all done</> : `${f.done} done`}</span>}
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>}
            </section>
          </>
        )}
        <FriendZoneTeaser className="mt-12" blurb="Turn these questions into a race: pick a topic, share a code, and answer together against the clock." />
      </div>
    </div>
  );
}
