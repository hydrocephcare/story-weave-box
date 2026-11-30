import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ChevronRight, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Mcq = { question: string; options: string[]; correct_answer: number; explanation?: string };
const STOP = new Set("about after again also because before between could during every other should their there these those through under which while would with from have this that into than them what when where will your".split(" "));
const terms = (value: string) => [...new Set(value.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)))].slice(0, 8);

export default function ArticleCompletionQuiz({ articleId, title, category }: { articleId: string; title: string; category: string }) {
  const [open, setOpen] = useState(false);
  const [questions, setQuestions] = useState<Mcq[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const loadedRef = useRef(false);
  const loadingRef = useRef(false);
  const keys = useMemo(() => terms(title), [title]);

  useEffect(() => {
    let live = true;
    loadedRef.current = false;
    loadingRef.current = false;
    setQuestions([]);
    setIndex(0);
    setSelected(null);
    setOpen(false);
    const load = async () => {
      if (loadedRef.current || loadingRef.current) return;
      loadingRef.current = true;
      try {
        const db = supabase as any;
        const valid = (rows: any[]) => rows.flatMap((row) => Array.isArray(row.questions) ? row.questions : [])
          .filter((q: any) => q?.question && Array.isArray(q.options) && q.options.length === 4
            && Number.isInteger(q.correct_answer) && q.correct_answer >= 0 && q.correct_answer < 4);
        const own = await db.from("mcq_sets").select("title,questions").eq("source_reference", articleId).eq("published", true).is("deleted_at", null).limit(2);
        let found = valid(own.data ?? []);
        if (found.length < 3 && category) {
          const nearby = await db.from("mcq_sets").select("title,questions").eq("published", true).eq("category", category).is("deleted_at", null).limit(50);
          const banks = nearby.data ?? [];
          const titleMatched = banks
            .filter((row: any) => keys.some((key) => String(row.title || "").toLowerCase().includes(key)))
            .flatMap((row: any) => valid([row]));
          const questionMatched = valid(banks).filter((q: Mcq) =>
            keys.some((key) => (q.question + " " + q.options.join(" ")).toLowerCase().includes(key)));
          found = [...found, ...titleMatched, ...questionMatched];
        }
        const unique = new Map<string, Mcq>();
        for (const q of found) unique.set(q.question.trim().toLowerCase(), q);
        if (live) {
          setQuestions([...unique.values()].slice(0, 5));
          loadedRef.current = true;
        }
      } catch {
        if (live) loadedRef.current = true;
      } finally {
        loadingRef.current = false;
      }
    };
    const onRead = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string }>).detail;
      if (detail?.id !== articleId) return;
      void load().then(() => { if (live) setOpen(true); });
    };
    window.addEventListener("ompath:note-read", onRead);
    return () => { live = false; window.removeEventListener("ompath:note-read", onRead); };
  }, [articleId, category, keys]);

  const q = questions[index];
  return (
    <Dialog open={open && questions.length > 0} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary">Reading completed</p>
            <DialogTitle className="mt-1 font-serif text-xl">Test what you learned</DialogTitle>
          </div>
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
        </div>
        <DialogDescription>You have finished reading {title}. Try these topic-related questions before moving on.</DialogDescription>
        {q && (
          <div className="mt-2">
            <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground"><span>Question {index + 1} of {questions.length}</span><span>{Math.round(((index + 1) / questions.length) * 100)}% complete</span></div>
            <p className="text-base font-semibold leading-relaxed text-foreground">{q.question}</p>
            <div className="mt-3 space-y-2">
              {q.options.map((option, i) => {
                const revealed = selected !== null;
                const correct = i === q.correct_answer;
                const chosen = selected === i;
                return <button key={i} type="button" disabled={revealed} onClick={() => setSelected(i)} className={`flex w-full items-start gap-3 rounded-lg border px-3 py-3 text-left text-sm transition-colors ${revealed && correct ? "border-emerald-500 bg-emerald-500/10" : chosen ? "border-rose-500 bg-rose-500/10" : "border-border hover:border-primary/50 hover:bg-muted/30"}`}>
                  <span className="font-bold text-primary">{String.fromCharCode(65+i)}.</span><span>{option}</span>
                </button>;
              })}
            </div>
            {selected !== null && <div className="mt-3 rounded-lg bg-muted/50 p-3 text-sm leading-relaxed"><p className="font-bold">{selected === q.correct_answer ? "Correct" : "Not quite — the correct answer is " + String.fromCharCode(65 + q.correct_answer)}</p>{q.explanation && <p className="mt-1 text-muted-foreground">{q.explanation}</p>}</div>}
            <div className="mt-4 flex justify-end">
              {selected === null ? <button type="button" onClick={() => setOpen(false)} className="rounded-full border border-border px-4 py-2 text-sm font-semibold">Not now</button>
                : <button type="button" onClick={() => { if (index + 1 >= questions.length) setOpen(false); else { setIndex((n) => n + 1); setSelected(null); } }} className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">{index + 1 >= questions.length ? "Finish quiz" : "Next question"}<ChevronRight className="h-4 w-4" /></button>}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
