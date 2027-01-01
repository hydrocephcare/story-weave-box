import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight, X } from "lucide-react";
import EssayAnswer from "@/components/EssayAnswer";
import TopicRevisionAction from "@/components/TopicRevisionAction";
import { rebalanceMcqAnswerLetters } from "@/lib/store";
import { loadTopic, loadTopicIndex, type Topic, type TopicIndexItem } from "@/lib/topics";
import { cn } from "@/lib/utils";
import { fairOnly } from "@/lib/fairMcq.js";

export type PracticeMcq = { q: string; o: string[]; a: number; e: string; u?: string; s?: string };
export type PracticeEssay = { q: string; a: string; marks?: number | null; u?: string; s?: string };

const FIRST = 10;
const TAIL = /\s*[✅✔☑✓]?\s*(?:correct\s*)?answers?\s*[:-]?\s*\(?[A-F]\)?\b.*$/i;
const stem = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 90);
/** The same question is shown once, stray "Answer: B" tails are removed, and the correct letters are spread. */
export function tidyMcqs(list: PracticeMcq[]): PracticeMcq[] {
  const seen = new Set<string>();
  const clean = list.filter((q) => { const k = stem(q.q); if (!k || seen.has(k) || q.o.length < 2) return false; seen.add(k); return true; })
    .map((q) => ({ ...q, q: q.q.replace(/\s*[-–—]{2,}\s*$/, ""), question: q.q, options: q.o.map((o) => o.replace(TAIL, "").trim()), correct_answer: q.a, explanation: q.e }));
  // a question whose answer can be told by its length waits until it has better options
  return rebalanceMcqAnswerLetters(fairOnly(clean) as typeof clean).map((b) => ({ q: b.q, o: b.options as string[], a: b.correct_answer as number, e: b.e, u: b.u, s: b.s }));
}
/** A model answer that arrived as one run of text, laid out as paragraphs and lists. */
const pretty = (m: string) => m.replace(/\r/g, "").replace(/\s+\*\s+(?=\S)/g, "\n- ").replace(/([.:;)])\s+(?=[a-eA-E]\)\s)/g, "$1\n\n").replace(/(\*\*)\s+(?=\*\*[A-Z])/g, "$1\n\n").replace(/\n{3,}/g, "\n\n").trim();
const wholeQuestion = (q: string) => { const t = q.replace(/\s+/g, " ").trim(); return /[?.:!)…]$/.test(t) ? t : `${t}…`; };

function Mcq({ q, n, topic }: { q: PracticeMcq; n: number; topic: string }) {
  const [pick, setPick] = useState<number | null>(null);
  const done = pick !== null;
  return (
    <li className="border-b border-border py-7 first:pt-4">
      <div className="sm:flex sm:gap-4">
        <span className="mb-2 block font-serif text-2xl font-bold leading-none tabular-nums text-primary sm:mb-0 sm:w-8 sm:shrink-0 sm:pt-0.5 sm:text-right">{n}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[19px] font-semibold leading-snug sm:text-xl">{q.q}</h3>
          <ul className="mt-4 grid gap-2.5">
            {q.o.map((o, i) => {
              const right = i === q.a, chosen = pick === i;
              return (
                <li key={i}>
                  <button type="button" disabled={done} onClick={() => setPick(i)} aria-pressed={chosen}
                    className={cn("flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-[17px] leading-snug transition-colors sm:text-lg",
                      !done && "border-border hover:border-primary hover:bg-primary/5",
                      done && right && "border-emerald-500/60 bg-emerald-500/10",
                      done && chosen && !right && "border-red-500/60 bg-red-500/10",
                      done && !chosen && !right && "border-border opacity-60")}>
                    <span className="w-5 shrink-0 font-bold text-muted-foreground">{"ABCDEF"[i]}</span>
                    <span className="min-w-0 flex-1">{o}</span>
                    {done && right && <Check className="mt-1 h-5 w-5 shrink-0 text-emerald-600" aria-label="Correct answer" />}
                    {done && chosen && !right && <X className="mt-1 h-5 w-5 shrink-0 text-red-600" aria-label="Your answer" />}
                  </button>
                </li>
              );
            })}
          </ul>
          {done && (
            <div className="mt-4 text-[17px] leading-relaxed sm:text-lg" role="status">
              <p className="font-bold">{pick === q.a ? "Correct." : `The answer is ${"ABCDEF"[q.a]}.`}</p>
              {q.e && <p className="mt-1 text-foreground/80">{q.e}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-5">
                {q.u && <Link to={q.u} className="inline-flex items-center gap-1 text-base font-bold text-primary hover:underline">More from {q.s} <ChevronRight className="h-4 w-4" aria-hidden /></Link>}
                <TopicRevisionAction question={q.q} options={q.o} explanation={q.e} correctAnswer={q.o[q.a]} category={topic} parentTopic={topic} compact />
              </div>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function Essay({ q, n }: { q: PracticeEssay; n: number }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-b border-border py-6 first:pt-4">
      <div className="sm:flex sm:gap-4">
        <span className="mb-2 block font-serif text-2xl font-bold leading-none tabular-nums text-primary sm:mb-0 sm:w-8 sm:shrink-0 sm:pt-0.5 sm:text-right">{n}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[19px] font-semibold leading-snug sm:text-xl">{wholeQuestion(q.q)}{q.marks ? <span className="font-normal text-muted-foreground"> ({q.marks} marks)</span> : null}</h3>
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-3 rounded-xl border border-border px-5 py-2.5 text-base font-bold hover:border-primary hover:text-primary">{open ? "Hide answer" : "Show answer"}</button>
          {open && <div className="mt-4 text-[17px] leading-relaxed sm:text-lg"><EssayAnswer text={pretty(q.a)} />{q.u && <Link to={q.u} className="mt-3 inline-flex items-center gap-1 text-base font-bold text-primary hover:underline">Read it in {q.s} <ChevronRight className="h-4 w-4" aria-hidden /></Link>}</div>}
        </div>
      </div>
    </li>
  );
}

const More = ({ left, onClick, what }: { left: number; onClick: () => void; what: string }) => left > 0
  ? <button type="button" onClick={onClick} className="mt-6 rounded-xl border border-border px-5 py-2.5 text-base font-bold hover:border-primary hover:text-primary">Show {left} more {what}</button> : null;

/** A plain numbered run of questions, for pages that lay out their own headings. */
export const McqList = ({ mcqs, topic }: { mcqs: PracticeMcq[]; topic: string }) => <ol>{mcqs.map((q, i) => <Mcq key={q.q} q={q} n={i + 1} topic={topic} />)}</ol>;

const count = (s: string) => s.split(/\s+/).filter(Boolean).length;
/** An essay has a full model answer. Anything shorter is a short-answer question, and marks its answer could not earn are not printed. */
export function sortWritten(list: PracticeEssay[]) {
  const seen = new Set<string>(), essays: PracticeEssay[] = [], shorts: PracticeEssay[] = [];
  for (const e of list) {
    const k = stem(e.q), n = count(e.a);
    if (!k || n < 8 || seen.has(k)) continue;
    seen.add(k);
    // The marks are printed after the question, so they are not repeated inside it.
    const item = { ...e, q: e.q.replace(/\s*[([]\s*\d+\s*(?:marks?|mks?)\s*[)\]]\s*$/i, "") };
    if (n >= 150) essays.push(item); else shorts.push((e.marks ?? 0) * 6 > n ? { ...item, marks: null } : item);
  }
  return { essays: essays.sort((a, b) => count(b.a) - count(a.a)), shorts };
}

/** What follows an article: multiple-choice questions first, then essay questions with the answer one tap away. */
export default function TopicPractice({ name, mcqs, essays, className = "" }: { name: string; mcqs: PracticeMcq[]; essays: PracticeEssay[]; className?: string }) {
  const [allMcqs, setAllMcqs] = useState(false), [allEssays, setAllEssays] = useState(false);
  const qs = useMemo(() => tidyMcqs(mcqs), [mcqs]);
  const { essays: es, shorts } = useMemo(() => sortWritten(essays), [essays]);
  const [allShorts, setAllShorts] = useState(false);
  if (!qs.length && !es.length && !shorts.length) return null;
  const heading = "font-serif text-[1.75rem] font-bold leading-tight sm:text-[2.1rem]";
  return (
    <div className={cn("print:hidden", className)}>
      {qs.length > 0 && (
        <section id="mcqs" aria-labelledby="mcqs-h" className="scroll-mt-28">
          <h2 id="mcqs-h" className={heading}>MCQs on {name}</h2>
          <p className="mt-2 text-[17px] text-muted-foreground">{qs.length} question{qs.length === 1 ? "" : "s"}. Choose an answer and the explanation opens under it.</p>
          <ol className="mt-3 border-t-2 border-foreground">{(allMcqs ? qs : qs.slice(0, FIRST)).map((q, i) => <Mcq key={q.q} q={q} n={i + 1} topic={name} />)}</ol>
          <More left={allMcqs ? 0 : qs.length - FIRST} onClick={() => setAllMcqs(true)} what="questions" />
        </section>
      )}
      {es.length > 0 && (
        <section id="essays" aria-labelledby="essays-h" className={cn("scroll-mt-28", qs.length > 0 && "mt-14 sm:mt-16")}>
          <h2 id="essays-h" className={heading}>Essay questions on {name}</h2>
          <p className="mt-2 text-[17px] text-muted-foreground">Write your answer first, then open the model answer and compare.</p>
          <ol className="mt-3 border-t-2 border-foreground">{(allEssays ? es : es.slice(0, FIRST)).map((q, i) => <Essay key={q.q} q={q} n={i + 1} />)}</ol>
          <More left={allEssays ? 0 : es.length - FIRST} onClick={() => setAllEssays(true)} what="essay questions" />
        </section>
      )}
      {shorts.length > 0 && (
        <section id="short-answers" aria-labelledby="shorts-h" className={cn("scroll-mt-28", (qs.length > 0 || es.length > 0) && "mt-14 sm:mt-16")}>
          <h2 id="shorts-h" className={heading}>Short-answer questions</h2>
          <p className="mt-2 text-[17px] text-muted-foreground">Answer each in a few lines, then check.</p>
          <ol className="mt-3 border-t-2 border-foreground">{(allShorts ? shorts : shorts.slice(0, FIRST)).map((q, i) => <Essay key={q.q} q={q} n={i + 1} />)}</ol>
          <More left={allShorts ? 0 : shorts.length - FIRST} onClick={() => setAllShorts(true)} what="questions" />
        </section>
      )}
    </div>
  );
}

export const topicMcqs = (t: Topic | null): PracticeMcq[] => t?.qs ?? [];
export const topicEssays = (t: Topic | null): PracticeEssay[] => (t?.es ?? []).map((e) => ({ q: e.q, a: e.m, marks: e.k, u: e.u, s: e.s }));

/** The topic a title is about: the longest topic name written in it that has questions behind it. "HIV & AIDS: notes" finds "HIV and AIDS". */
export function topicInTitle(title: string, index: TopicIndexItem[]): TopicIndexItem | null {
  const norm = (s: string) => ` ${s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()} `;
  const t = norm(title);
  let best: TopicIndexItem | null = null;
  for (const x of index) {
    if (!x.q || x.n.length < 3) continue;
    if ([x.n, ...x.a].some((n) => n.length >= 3 && t.includes(norm(n))) && (!best || x.n.length > best.n.length || (x.n.length === best.n.length && x.q > best.q))) best = x;
  }
  return best;
}
/** The site's topic page behind an article, with its questions and its reading list. */
export function useTopicOf(title: string | null | undefined): Topic | null {
  const [topic, setTopic] = useState<Topic | null>(null);
  useEffect(() => {
    let on = true;
    setTopic(null);
    if (title) void loadTopicIndex().then((ix) => topicInTitle(title, ix)).then((x) => (x ? loadTopic(x.s) : null)).then((t) => { if (on) setTopic(t); }).catch(() => undefined);
    return () => { on = false; };
  }, [title]);
  return topic;
}
