import { useEffect, useState } from "react";
import { Loader2, CheckCircle2, XCircle, ArrowRight, RotateCcw } from "lucide-react";
import { askOmpathAi } from "@/lib/topicWriter";
import TopicRevisionAction from "@/components/TopicRevisionAction";

type Question = { question: string; options: string[]; answer: number; explanation: string };
function parseQuestions(raw: string): Question[] {
  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  try {
    const data = JSON.parse(raw.slice(start, end + 1));
    if (!Array.isArray(data)) return [];
    return data.filter((q) => q && typeof q.question === "string" && Array.isArray(q.options)
      && q.options.length === 4 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4
      && q.options.every((x: unknown) => typeof x === "string" && x.trim())
      && new Set(q.options.map((x: string) => x.trim().toLowerCase())).size === 4
      && typeof q.explanation === "string" && q.explanation.length >= 15)
      .slice(0, 3).map((q) => ({ question: q.question.trim(), options: q.options.map((x: string) => x.trim()), answer: q.answer, explanation: q.explanation.trim() }));
  } catch { return []; }
}

/** A short formative check. The answer and rationale remain hidden until the learner selects an option. */
export default function TopicKnowledgeCheck({ topic, unit, overview, sourceText }: { topic: string; unit: string; overview: string; sourceText: string }) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true); setFailed(false); setQuestions([]); setIndex(0); setSelected(null); setScore(0); setFinished(false);
    const prompt = `Create exactly 3 short formative single-best-answer questions to check whether a medical student understood this topic after reading the explanation. Start with basic understanding, then mechanism, then a clinical/exam application if appropriate. Four concise options per question. One unambiguously correct answer. The explanation must teach why the answer is right in simple language. Use only facts explicitly supported by the explanation or source notes; do not add unrelated facts, arbitrary timelines, unsupported thresholds or advanced distractors. Return ONLY JSON array: [{"question":"...","options":["...","...","...","..."],"answer":0,"explanation":"..."}].\nTOPIC: ${topic} ${unit}\nEXPLANATION:\n${overview.slice(0, 1800)}\nSOURCE NOTE EXTRACT:\n${sourceText.slice(0, 1800)}`;
    askOmpathAi(prompt, "", topic, unit).then((raw) => {
      if (!alive) return;
      const parsed = parseQuestions(raw);
      if (parsed.length < 2) throw new Error("Not enough valid questions");
      setQuestions(parsed);
    }).catch(() => { if (alive) setFailed(true); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [topic, unit, overview, sourceText]);

  if (loading) return <div className="mt-5 flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-3 py-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin text-primary" /> Preparing a short understanding check…</div>;
  if (failed || !questions.length) return <p className="mt-4 text-xs text-muted-foreground">The understanding check is temporarily unavailable. You can still revise using the notes and question banks below.</p>;
  if (finished) return <section className="mt-5 rounded-2xl border border-primary/20 bg-primary/5 p-4">
    <p className="text-xs font-bold uppercase tracking-wider text-primary">Understanding check complete</p>
    <p className="mt-1 font-serif text-xl font-bold">You scored {score} out of {questions.length}</p>
    <button type="button" onClick={() => { setIndex(0); setSelected(null); setScore(0); setFinished(false); }} className="mt-3 inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-muted"><RotateCcw className="h-4 w-4" /> Try again</button>
  </section>;
  const q = questions[index];
  return <section className="mt-5 rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5" aria-label="Check your understanding">
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs font-bold uppercase tracking-wider text-primary">Check your understanding</p>
      <span className="text-xs tabular-nums text-muted-foreground">{index + 1} of {questions.length}</span>
    </div>
    <p className="mt-3 text-sm font-semibold leading-relaxed">{q.question}</p>
    <div className="mt-3 grid gap-2">
      {q.options.map((option, i) => {
        const chosen = selected === i, correct = i === q.answer;
        const revealed = selected !== null;
        return <button key={i} type="button" disabled={revealed} onClick={() => { setSelected(i); if (i === q.answer) setScore((v) => v + 1); }} className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${revealed && correct ? "border-emerald-500/50 bg-emerald-500/10" : chosen ? "border-destructive/50 bg-destructive/5" : "border-border bg-card hover:border-primary/50"}`}>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold">{String.fromCharCode(65+i)}</span><span className="flex-1">{option}</span>
          {revealed && correct && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
          {revealed && chosen && !correct && <XCircle className="h-4 w-4 shrink-0 text-destructive" />}
        </button>;
      })}
    </div>
    {selected !== null && <div className="mt-3 rounded-xl border border-border bg-card p-3">
      <p className="text-sm font-bold">{selected === q.answer ? "Correct." : `Not quite. The correct answer is ${String.fromCharCode(65+q.answer)}.`}</p>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{q.explanation}</p>
      <TopicRevisionAction question={q.question} options={q.options} explanation={q.explanation} correctAnswer={q.options[q.answer]} category={topic} parentTopic={topic} compact />
      <button type="button" onClick={() => { if (index + 1 >= questions.length) setFinished(true); else { setIndex((v) => v + 1); setSelected(null); } }} className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">{index + 1 >= questions.length ? "See my score" : "Next question"} <ArrowRight className="h-4 w-4" /></button>
    </div>}
  </section>;
}
