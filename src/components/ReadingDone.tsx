import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, ChevronRight, ClipboardCheck, Layers, Sparkles, X } from "lucide-react";
import ArticleCompletionQuiz, { loadQuestions, type Mcq } from "@/components/ArticleCompletionQuiz";
import PictureThumb from "@/components/PictureThumb";
import type { Related } from "@/components/RelatedReading";
import { supabase } from "@/integrations/supabase/client";
import { openAI } from "@/lib/aiEvents";
import { tidyTitle } from "@/lib/examMeta";
import { useFinishedReading } from "@/lib/finishedReading";
import { requestDeck } from "@/lib/myDecks";
import { usePictures } from "@/lib/pictures";
import { useReadNext } from "@/lib/readNext";
import { buildFlashcardPath } from "@/lib/store";

const KEY = "ompath_finished";
const shownToday = (path: string) => { try { return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>)[path] === new Date().toDateString(); } catch { return false; } };
const remember = (path: string) => { try { const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>; delete all[path]; localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...Object.entries(all), [path, new Date().toDateString()]].slice(-200)))); } catch { /* storage blocked */ } };

/** A deck on the same subject, for a topic page, which has no deck of its own. */
async function deckAbout(name: string): Promise<string | null> {
  if (name.trim().length < 4) return null;
  try {
    const { data } = await (supabase as any).from("flashcard_sets").select("id,title,slug").ilike("title", `%${name.replace(/[%_,()]/g, " ").trim()}%`).eq("published", true).is("deleted_at", null).is("owner_id", null).limit(1);
    return data?.[0] ? buildFlashcardPath(data[0]) : null;
  } catch { return null; }
}
const within = <T,>(p: Promise<T>, fallback: T) => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), 5000))]);

/**
 * The small card that comes up when a page has been read to its end: the flashcards and questions that are ready for it, and one good
 * thing to read next. It offers only what is really there, once a day for each page.
 */
export default function ReadingDone({ id, title, course = "", selector, linked, questions = 0, enabled = true }: {
  /** the note's id, when it is a note */ id?: string; title: string; course?: string; /** the text that counts as the page */ selector: string; linked: Related[]; /** questions already on this page, under #mcqs */ questions?: number; enabled?: boolean;
}) {
  const path = window.location.pathname;
  const [open, setOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [deck, setDeck] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<Mcq[]>([]);
  const now = useRef(path);
  now.current = path;
  useEffect(() => { setOpen(false); setQuizOpen(false); setDeck(null); setQuiz([]); }, [path]);
  const next = useReadNext(enabled ? { title, course } : undefined, linked).find((x) => x.kind === "topic" || x.kind === "article");
  const article = usePictures("article"), topic = usePictures("topic");

  useFinishedReading(path, selector, () => {
    if (shownToday(path)) return;
    remember(path);
    void Promise.all([within(id ? requestDeck(id) : deckAbout(title), null), questions ? [] : within(loadQuestions(id ?? "", title, course), [])]).then(([d, q]) => {
      if (now.current !== path) return;
      setDeck(d); setQuiz(q); setOpen(true);
      if (d) window.dispatchEvent(new Event("ompath:deck-ready"));
    });
  }, enabled);

  const count = questions || quiz.length;
  const row = "flex w-full items-center gap-3 py-3 text-left hover:text-primary";
  const icon = "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary";
  const arrow = <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />;
  const what = (a: string, b: string) => <span className="min-w-0 flex-1"><span className="block text-base font-bold leading-snug">{a}</span><span className="block text-sm text-muted-foreground">{b}</span></span>;
  return (
    <>
      {open && (
        <section role="dialog" aria-label="You finished reading" className="fixed inset-x-3 bottom-16 z-50 mx-auto max-w-md rounded-2xl border border-border bg-background p-5 shadow-2xl animate-in slide-in-from-bottom-4 fade-in lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-[24rem] print:hidden">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" aria-hidden />
            <p className="min-w-0 flex-1 font-serif text-xl font-bold leading-snug">You finished {tidyTitle(title)}</p>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="-mr-1 -mt-1 rounded-full p-2 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
          </div>
          <div className="mt-2 divide-y divide-border">
            {deck && <Link to={deck} onClick={() => setOpen(false)} className={row}><span className={icon}><Layers className="h-5 w-5" aria-hidden /></span>{what("Your flashcards are ready", "Revise it before you forget it")}{arrow}</Link>}
            {questions > 0
              ? <a href="#mcqs" onClick={() => setOpen(false)} className={row}><span className={icon}><ClipboardCheck className="h-5 w-5" aria-hidden /></span>{what(`${count} MCQs are ready`, "Test what you just read")}{arrow}</a>
              : count > 0 && <button type="button" onClick={() => { setOpen(false); setQuizOpen(true); }} className={row}><span className={icon}><ClipboardCheck className="h-5 w-5" aria-hidden /></span>{what(`${count} ${count === 1 ? "question is" : "questions are"} ready`, "Test what you just read")}{arrow}</button>}
            {!deck && count === 0 && <button type="button" onClick={() => { setOpen(false); openAI(`Ask me 5 exam-style MCQs on ${title}, one at a time, and mark my answers.`); }} className={row}><span className={icon}><Sparkles className="h-5 w-5" aria-hidden /></span>{what("Quiz me on this", "Five questions, one at a time")}{arrow}</button>}
            {next && <Link to={next.to} onClick={() => setOpen(false)} className={row}><PictureThumb picture={(next.kind === "topic" ? topic : article)?.(next.id) ?? null} title={next.title} className="h-11 w-11" />{what(tidyTitle(next.title), "Read next")}{arrow}</Link>}
          </div>
        </section>
      )}
      <ArticleCompletionQuiz questions={quiz} open={quizOpen} onOpenChange={setQuizOpen} title={title} />
    </>
  );
}
