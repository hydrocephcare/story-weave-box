import { useEffect, useMemo, useState } from "react";
import { useMyYear } from "@/hooks/useMyYear";
import { visibleToYear } from "@/lib/noteRank";
import { Link } from "react-router-dom";
import StudySpace, { Figures, Nothing } from "@/components/StudySpace";
import { supabase } from "@/integrations/supabase/client";
import { buildMcqPath } from "@/lib/store";
import { Skeleton } from "@/components/ui/skeleton";

type Unit = { category: string; answered: number; correct: number; last_at: string | null; peer_pct: number | null };
type WeakSet = { id: string; title: string; slug: string | null; category: string; answered: number; correct: number };
type Perf = { answered: number; correct: number; peers: number; percentile: number | null; units: Unit[]; weak_sets: WeakSet[] };

const pct = (c: number, a: number) => (a ? Math.round((100 * c) / a) : 0);
const tone = (p: number) => (p >= 70 ? "bg-emerald-500" : p >= 50 ? "bg-amber-500" : "bg-rose-500");

/** /performance: how the signed-in student is doing across the MCQ banks, by unit, with weak areas and a peer comparison. */
export default function MyPerformance() {
  const [rawPerf, setPerf] = useState<Perf | null | undefined>(undefined);
  const { year } = useMyYear();
  useEffect(() => {
    let on = true;
    void Promise.resolve((supabase as any).rpc("my_performance")).then(({ data }: { data: Perf | null }) => { if (on) setPerf(data ?? null); }, () => { if (on) setPerf(null); });
    return () => { on = false; };
  }, []);

  // only the student's year (the position among peers is shown for all years, so it is hidden when filtered)
  const perf = useMemo<Perf | null | undefined>(() => {
    if (!rawPerf || !year) return rawPerf;
    const units = rawPerf.units.filter((u) => visibleToYear(u.category, year));
    return { ...rawPerf, units, weak_sets: rawPerf.weak_sets.filter((w) => visibleToYear(w.category, year)), answered: units.reduce((n, u) => n + u.answered, 0), correct: units.reduce((n, u) => n + u.correct, 0), percentile: null };
  }, [rawPerf, year]);
  const overall = perf ? pct(perf.correct, perf.answered) : 0;
  const weakUnits = (perf?.units ?? []).filter((u) => u.answered >= 5).slice(0, 3);

  const name = (c: string) => c.replace(/^Year \d\s*:\s*/, "");

  return (
    <StudySpace here="/performance" title="My scores" lead="How you are doing on practice questions, unit by unit, beside other students.">
      {perf === undefined && <div className="space-y-4"><Skeleton className="h-16 w-full" /><Skeleton className="h-64 w-full" /></div>}
      {(perf === null || perf?.answered === 0) && <Nothing title="No scores yet" to="/mcqs" action="Choose questions">Answer some multiple-choice questions and your score for each unit appears here.</Nothing>}

      {perf && perf.answered > 0 && <>
        <Figures items={[
          { value: `${overall}%`, label: `${perf.correct.toLocaleString()} of ${perf.answered.toLocaleString()} correct` },
          { value: perf.units.length, label: perf.units.length === 1 ? "unit practised" : "units practised" },
          ...(perf.percentile != null ? [{ value: `Top ${Math.max(1, 100 - perf.percentile)}%`, label: `of ${perf.peers} students` }] : [{ value: perf.weak_sets.length, label: "sets to repeat" }]),
        ]} />
        <div className="mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-2">
          <section>
            <h2 className="font-serif text-2xl font-bold">By unit</h2>
            {weakUnits.length > 0 && <p className="mt-1 text-[15px] text-muted-foreground">Lowest so far: {weakUnits.map((u) => name(u.category)).join(", ")}.</p>}
            <ul className="mt-1">
              {perf.units.map((u) => {
                const p = pct(u.correct, u.answered);
                return (
                  <li key={u.category} className="border-b border-border py-3.5">
                    <div className="flex items-baseline justify-between gap-3"><span className="text-[15px] font-semibold">{name(u.category)}</span><span className="shrink-0 font-bold tabular-nums">{p}%</span></div>
                    <div className="relative mt-2 h-2 rounded-full bg-muted" role="img" aria-label={`${p} percent correct${u.peer_pct != null ? `, students average ${u.peer_pct} percent` : ""}`}>
                      <div className={`h-full rounded-full ${tone(p)}`} style={{ width: `${p}%` }} />
                      {u.peer_pct != null && <div className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: `${u.peer_pct}%` }} />}
                    </div>
                    <p className="mt-1.5 text-[13px] text-muted-foreground">{u.correct} of {u.answered} correct{u.peer_pct != null ? `. The line marks the student average, ${u.peer_pct}%.` : ""}</p>
                  </li>
                );
              })}
            </ul>
          </section>
          <section>
            <h2 className="font-serif text-2xl font-bold">Practise these again</h2>
            {perf.weak_sets.length > 0 ? <ul className="mt-1">
              {perf.weak_sets.map((s) => (
                <li key={s.id}><Link to={buildMcqPath({ id: s.id, title: s.title, slug: s.slug })} className="group flex items-center justify-between gap-4 border-b border-border py-3.5">
                  <span className="min-w-0"><span className="block text-[15px] font-semibold leading-snug group-hover:text-primary">{s.title}</span><span className="mt-0.5 block text-[13px] text-muted-foreground">{name(s.category)}</span></span>
                  <span className="shrink-0 font-bold tabular-nums">{pct(s.correct, s.answered)}%</span>
                </Link></li>
              ))}
            </ul> : <p className="mt-2 text-[15px] text-muted-foreground">No set stands out as weak. <Link to="/smart-practice" className="font-semibold text-primary hover:underline">Try ten mixed questions</Link></p>}
          </section>
        </div>
      </>}
    </StudySpace>
  );
}
