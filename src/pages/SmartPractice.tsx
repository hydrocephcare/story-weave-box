import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import StudySpace, { Nothing } from "@/components/StudySpace";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMyYear } from "@/hooks/useMyYear";
import { visibleToYear } from "@/lib/noteRank";
import { Skeleton } from "@/components/ui/skeleton";
import QuizRunner, { toItems, type QItem } from "@/components/QuizRunner";

type Perf = { units: { category: string; answered: number; correct: number }[] } | null;
type Mistake = { set_id: string; idx: number; question: string; correct: number; options: string[] | null; explanation: string | null; category: string };
const SIZE = 10;
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** /smart-practice: ten questions built from the student's own mistakes and weakest units. */
export default function SmartPractice() {
  const { user } = useAuth();
  const { year } = useMyYear();
  const [items, setItems] = useState<QItem[] | null | undefined>(undefined);
  const [why, setWhy] = useState("");
  const [result, setResult] = useState<{ score: number; wrong: QItem[] } | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let on = true;
    setItems(undefined); setResult(null);
    void (async () => {
      const db = supabase as any;
      const [perfRes, misRes] = await Promise.all([db.rpc("my_performance"), db.rpc("my_mistakes", { p_limit: 40 })]);
      const perf = perfRes.data as Perf, mistakes = ((misRes.data ?? []) as Mistake[]).filter((m) => visibleToYear(m.category, year));
      const picked: QItem[] = shuffle(mistakes)
        .filter((m) => Array.isArray(m.options) && m.options.length >= 2)
        .slice(0, 5)
        .map((m) => ({ key: `${m.set_id}:${m.idx}`, setId: m.set_id, idx: m.idx, question: m.question, options: m.options as string[], correct: m.correct, explanation: m.explanation ?? undefined, category: m.category }));
      const seen = new Set(picked.map((p) => p.key));
      const weak = (perf?.units ?? []).filter((u) => visibleToYear(u.category, year) && u.answered >= 5).map((u) => ({ category: u.category, pct: u.correct / u.answered })).sort((a, b) => a.pct - b.pct).slice(0, 3);
      for (const w of weak) {
        if (picked.length >= SIZE) break;
        const { data } = await db.from("mcq_sets").select("id,category,questions").eq("published", true).is("deleted_at", null).eq("category", w.category).limit(6);
        const pool = shuffle<QItem>(((data ?? []) as { id: string; category: string; questions: unknown }[]).flatMap((st) => toItems(st.id, st.category, st.questions))).filter((q) => !seen.has(q.key));
        for (const q of pool) { if (picked.length >= SIZE) break; seen.add(q.key); picked.push(q); }
      }
      // a student with little history yet still gets ten questions: top up from that year's own MCQ sets
      if (picked.length < SIZE && year) {
        const { data } = await db.from("mcq_sets").select("id,category,questions").eq("published", true).is("deleted_at", null).ilike("category", `Year ${year}:%`).limit(12);
        const pool = shuffle<QItem>(((data ?? []) as { id: string; category: string; questions: unknown }[]).flatMap((st) => toItems(st.id, st.category, st.questions))).filter((q) => !seen.has(q.key));
        for (const q of pool) { if (picked.length >= SIZE) break; seen.add(q.key); picked.push(q); }
      }
      if (!on) return;
      setWhy(weak.length ? `From your mistakes and your weakest units: ${weak.map((w) => w.category.replace(/^Year \d\s*:\s*/, "")).join(", ")}.` : mistakes.length ? "From questions you got wrong." : "");
      setItems(picked.length ? shuffle(picked) : null);
    })().catch(() => on && setItems(null));
    return () => { on = false; };
  }, [round, year]);

  return (
    <StudySpace here="/smart-practice" title="Ten questions for you" lead={why || `Questions you missed and your weakest units come first${year ? `, all from Year ${year}` : ""}.`}>
      {!user && <Nothing title="Sign in to practise" to="/login?redirect=/smart-practice" action="Sign in">These ten questions are picked from your own answers, so we need to know who you are.</Nothing>}
      {user && items === undefined && <div className="mx-auto max-w-3xl space-y-3"><Skeleton className="h-6 w-full" /><Skeleton className="h-64 w-full" /></div>}
      {user && items === null && <Nothing title="Nothing to pick from yet" to="/mcqs" action="Choose questions">Answer a few multiple-choice questions first, then come back.</Nothing>}
      {user && items && !result && <div className="mx-auto max-w-3xl"><QuizRunner key={round} items={items} onDone={(score, wrong) => setResult({ score, wrong })} /></div>}

      {result && items && (
        <div className="mx-auto max-w-3xl">
          <p className="font-serif text-5xl font-bold tabular-nums">{result.score}<span className="text-2xl text-muted-foreground"> out of {items.length}</span></p>
          <p className="mt-2 text-[15px] text-muted-foreground">{result.score >= items.length * 0.8 ? "Excellent. You know these topics." : result.score >= items.length * 0.5 ? "Good progress. Go over what you missed." : "Each question you missed is now in your mistakes."}</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <button type="button" onClick={() => setRound((r) => r + 1)} className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Another ten</button>
            <Link to="/mistakes" className="font-semibold text-primary hover:underline">Go over my mistakes</Link>
            <Link to="/friend-zone" className="font-semibold text-primary hover:underline">Challenge a friend</Link>
          </div>
        </div>
      )}
    </StudySpace>
  );
}
