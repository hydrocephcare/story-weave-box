import { useEffect, useMemo, useState } from "react";
import { useMyYear } from "@/hooks/useMyYear";
import { visibleToYear } from "@/lib/noteRank";
import { Link } from "react-router-dom";
import StudySpace, { Nothing } from "@/components/StudySpace";
import { Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { buildMcqPath } from "@/lib/store";
import TopicRevisionAction from "@/components/TopicRevisionAction";
import { Skeleton } from "@/components/ui/skeleton";

type Mistake = { set_id: string; set_title: string; set_slug: string | null; category: string; idx: number; question: string; selected: number; correct: number; options: string[] | null; explanation: string | null; at: string };

/** /mistakes: every question the student's latest attempt got wrong, with the right answer and the explanation. */
export default function MyMistakes() {
  const [items, setItems] = useState<Mistake[] | null | undefined>(undefined);
  const [unit, setUnit] = useState("");
  const { year } = useMyYear();
  const [done, setDone] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("mistakes-understood") || "[]")); } catch { return new Set(); }
  });
  useEffect(() => {
    let on = true;
    void Promise.resolve((supabase as any).rpc("my_mistakes", { p_limit: 100 })).then(({ data }: { data: Mistake[] | null }) => { if (on) setItems(data ?? null); }, () => { if (on) setItems(null); });
    return () => { on = false; };
  }, []);

  const key = (m: Mistake) => `${m.set_id}:${m.idx}`;
  const mark = (m: Mistake) => setDone((prev) => {
    const next = new Set(prev); next.add(key(m));
    try { localStorage.setItem("mistakes-understood", JSON.stringify([...next])); } catch { /* the list still updates on screen */ }
    return next;
  });
  const open = useMemo(() => (items ?? []).filter((m) => !done.has(key(m)) && visibleToYear(m.category, year)), [items, done, year]);
  const units = useMemo(() => [...new Set(open.map((m) => m.category))].sort(), [open]);
  const shown = open.filter((m) => !unit || !units.includes(unit) || m.category === unit);

  const name = (c: string) => c.replace(/^Year \d\s*:\s*/, "");
  const count = (u: string) => open.filter((m) => m.category === u).length;

  return (
    <StudySpace here="/mistakes" title="My mistakes" lead="Questions you last got wrong, with the right answer and why. Answer one correctly and it leaves this list."
      aside={open.length > 0 ? <Link to="/smart-practice" className="rounded-full bg-[hsl(var(--highlight))] px-5 py-2.5 text-sm font-bold text-[hsl(var(--ink))] hover:opacity-90">Practise them</Link> : undefined}>
      {items === undefined && <div className="space-y-4"><Skeleton className="h-40 w-full" /><Skeleton className="h-40 w-full" /></div>}
      {(items === null || (items && items.length === 0)) && <Nothing title="No mistakes yet" to="/mcqs" action="Choose questions">Questions you miss are collected here so you can go over them.</Nothing>}
      {items && items.length > 0 && open.length === 0 && <Nothing title="All clear" to="/smart-practice" action="Ten questions for me">You have been through every question you missed.</Nothing>}

      {open.length > 0 && (
        <div className={units.length > 1 ? "grid gap-x-12 gap-y-6 lg:grid-cols-[220px_minmax(0,1fr)]" : "mx-auto max-w-3xl"}>
          {units.length > 1 && <nav aria-label="Unit" className="-mx-5 flex gap-1 overflow-x-auto px-5 lg:mx-0 lg:block lg:self-start lg:px-0 lg:sticky lg:top-24" style={{ scrollbarWidth: "none" }}>
            {["", ...units].map((u) => (
              <button key={u || "all"} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)} className={`flex shrink-0 items-baseline justify-between gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-semibold lg:w-full lg:whitespace-normal ${unit === u ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"}`}>
                {u ? name(u) : "All units"}<span className="font-normal tabular-nums">{u ? count(u) : open.length}</span>
              </button>
            ))}
          </nav>}
          <ul className="min-w-0">
            {shown.map((m) => (
              <li key={key(m)} className="border-b border-border py-6 first:pt-0">
                <p className="text-[13px] text-muted-foreground">{name(m.category)}</p>
                <p className="mt-1 text-[17px] font-semibold leading-snug">{m.question}</p>
                {Array.isArray(m.options) && (
                  <ul className="mt-3 space-y-0.5">
                    {m.options.map((o, i) => {
                      const right = i === m.correct, wrong = i === m.selected && !right;
                      return (
                        <li key={i} className={`flex items-start gap-2.5 rounded-lg px-3 py-2 text-[15px] ${right ? "bg-emerald-500/10 font-semibold" : wrong ? "bg-rose-500/10" : ""}`}>
                          {right ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Correct answer" /> : wrong ? <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-label="Your answer" /> : <span className="w-4 shrink-0" />}
                          <span>{o}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {m.explanation && <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground"><strong className="text-foreground">Why:</strong> {m.explanation}</p>}
                <TopicRevisionAction question={m.question} options={m.options ?? []} explanation={m.explanation ?? undefined} correctAnswer={m.options?.[m.correct]} category={m.category} compact />
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                  <button type="button" onClick={() => mark(m)} className="rounded-lg border border-border px-4 py-2 font-semibold hover:border-primary hover:text-primary">I understand this now</button>
                  <Link to={buildMcqPath({ id: m.set_id, title: m.set_title, slug: m.set_slug })} className="font-semibold text-primary hover:underline">Open the whole set</Link>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </StudySpace>
  );
}
