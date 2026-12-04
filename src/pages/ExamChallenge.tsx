import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, BookOpen, Check, Loader2, Search, Swords, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMyYear } from "@/hooks/useMyYear";
import { visibleToYear } from "@/lib/noteRank";
import { isPublicMcqSet } from "@/lib/content-policy";
import { toItems } from "@/components/QuizRunner";
import { createRoom, newToken, saveNick, saveToken, shuffle, type ZoneQuestion } from "@/lib/zone";
import { getCategoryDisplayName } from "@/lib/store";

type SetRow = { id: string; title: string; category: string; questions: unknown; source_type?: string | null };

export default function ExamChallenge() {
  const nav = useNavigate();
  const { user } = useAuth();
  const { year } = useMyYear();
  const [rows, setRows] = useState<SetRow[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [nick, setNick] = useState(() => {
    const meta = user?.user_metadata as { full_name?: string; name?: string } | undefined;
    return (meta?.full_name || meta?.name || "").trim().split(/\s+/)[0] || "Student";
  });
  const [count, setCount] = useState(20);
  const [perQuestion, setPerQuestion] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    (supabase as any).from("mcq_sets")
      .select("id,title,category,questions,source_type")
      .eq("published", true).is("deleted_at", null)
      .order("updated_at", { ascending: false }).limit(700)
      .then(({ data, error: e }: { data: SetRow[] | null; error: unknown }) => {
        if (!live) return;
        if (e) { setError("The exam question catalogue could not be loaded."); setRows([]); return; }
        setRows((data || []).filter((r) => isPublicMcqSet(r) && visibleToYear(r.category || "", year) && toItems(r.id, r.category, r.questions).length >= 3));
      }).catch(() => { if (live) { setRows([]); setError("The exam question catalogue could not be loaded."); } });
    return () => { live = false; };
  }, [year]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (rows || []).filter((r) => !term || `${r.title} ${r.category}`.toLowerCase().includes(term));
  }, [rows]);
  const chosen = useMemo(() => (rows || []).filter((r) => selected.includes(r.id)), [rows, selected]);
  const pool = useMemo(() => chosen.flatMap((r) => toItems(r.id, r.category, r.questions)), [chosen]);
  const toggle = (id: string) => setSelected((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const makeRoom = async () => {
    setError("");
    if (!user) { setError("Sign in before creating a competitive exam room."); return; }
    if (!nick.trim()) { setError("Enter the name your friend will see."); return; }
    if (pool.length < 3) { setError("Select at least one question set containing three or more MCQs."); return; }
    setBusy(true);
    try {
      const chosenQuestions = shuffle(pool).slice(0, Math.min(80, count, pool.length));
      const questions: ZoneQuestion[] = chosenQuestions.map((q) => ({
        q: q.question, options: q.options, correct: q.correct,
        explanation: q.explanation || "", kind: "mcq",
      }));
      const token = newToken();
      const hostName = nick.trim().slice(0, 24);
      saveNick(hostName);
      const made = await createRoom({
        title: chosen.length === 1 ? chosen[0].title : `Mixed exam · ${chosen.length} question sets`,
        topic: chosen.map((r) => r.title).slice(0, 3).join(" + "),
        mode: "speed",
        settings: { game: "quiz", assessment: 1, perQuestionSec: perQuestion, pace: "live", maxLeaves: 3, late: 0 },
        ai: null, questions, nick: hostName, token,
      });
      saveToken(made.code, token);
      nav(`/zone/${made.code}`);
    } catch (e) {
      setError((e as Error).message || "Could not create the examination room.");
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <Helmet><title>Challenge a friend with an exam | Ompath Study</title><meta name="description" content="Create a live medical MCQ examination from Ompath Study question banks and past-paper MCQs, then invite a friend with a room code." /><meta name="robots" content="noindex" /></Helmet>
      <Link to="/exams" className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" /> Exam Centre</Link>
      <div className="mt-5 flex items-center gap-3">
        <div className="rounded-2xl bg-primary/10 p-3 text-primary"><Swords className="h-7 w-7" /></div>
        <div><p className="text-xs font-bold uppercase tracking-wider text-primary">Competitive assessment</p><h1 className="font-serif text-3xl font-bold sm:text-4xl">Challenge a friend</h1></div>
      </div>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">Build a shared, live MCQ exam from published question banks and past-paper MCQs. Your friend joins using a room code; the host starts the exam when both are ready. Each participant answers independently and the live scoreboard compares results.</p>

      <section className="mt-6 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-serif text-lg font-bold"><Users className="h-5 w-5 text-primary" /> Exam settings</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="text-sm font-semibold">Your display name<input value={nick} onChange={(e) => setNick(e.target.value)} maxLength={24} className="mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2.5 font-normal" /></label>
          <label className="text-sm font-semibold">Number of questions<select value={count} onChange={(e) => setCount(Number(e.target.value))} className="mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2.5 font-normal">{[5,10,15,20,30,40,50,80].map((n) => <option key={n} value={n}>{n} questions</option>)}</select></label>
          <label className="text-sm font-semibold">Time per question<select value={perQuestion} onChange={(e) => setPerQuestion(Number(e.target.value))} className="mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2.5 font-normal">{[15,20,30,45,60].map((n) => <option key={n} value={n}>{n} seconds</option>)}</select></label>
        </div>
      </section>

      <section className="mt-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-serif text-xl font-bold">Choose question sets</h2><p className="mt-1 text-xs text-muted-foreground">Includes published MCQ banks and past-paper MCQ sets available to your academic year.</p></div><span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{pool.length} MCQs selected</span></div>
        <div className="relative mt-3"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by paper, subject or unit" className="w-full rounded-xl border border-border bg-background py-3 pl-10 pr-3 text-sm" /></div>
        {rows === null ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> : (
          <div className="mt-3 space-y-2">
            {filtered.slice(0,100).map((r) => {
              const active = selected.includes(r.id), n = toItems(r.id, r.category, r.questions).length;
              return <button key={r.id} type="button" onClick={() => toggle(r.id)} aria-pressed={active} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${active ? "border-primary bg-primary/5" : "border-border bg-card hover:border-primary/50"}`}>
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${active ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{active && <Check className="h-3.5 w-3.5" />}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{r.title}</span><span className="block truncate text-xs text-muted-foreground">{getCategoryDisplayName(r.category)} · {r.source_type === "past_paper" ? "Past-paper MCQs" : "Question bank"}</span></span>
                <span className="shrink-0 text-xs font-bold text-muted-foreground">{n} MCQs</span>
              </button>;
            })}
            {filtered.length === 0 && <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No matching published MCQ sets.</p>}
          </div>
        )}
      </section>

      {error && <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
      <div className="sticky bottom-3 mt-6 rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur sm:p-4">
        <button type="button" onClick={() => void makeRoom()} disabled={busy || pool.length < 3} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-bold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating room…</> : <><Swords className="h-4 w-4" /> Create exam room and get join code</>}</button>
        <p className="mt-2 text-center text-xs text-muted-foreground">Your friend joins the room link or enters its code. Both of you start from the shared lobby.</p>
      </div>
      <p className="mt-5 text-xs text-muted-foreground"><BookOpen className="mr-1 inline h-3.5 w-3.5" /> Written SAQs and essays need a separate written-response and marking workflow; this first room builder currently supports MCQs only.</p>
    </main>
  );
}
