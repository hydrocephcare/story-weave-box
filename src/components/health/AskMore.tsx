import { useState } from "react";
import { Send } from "lucide-react";
import { Words } from "@/components/health/HealthArticle";
import { askAbout } from "@/lib/healthAsk";

const IDEAS = ["What should I ask the doctor?", "How are the first two different?", "What can make it worse?"];
type Cause = { name: string; what: string; clue: string; tests: string; plan: string };
/** A question of the reader's own about the result, answered from the text of these pages. */
export default function AskMore({ asked, causes }: { asked: { yes: string[]; no: string[] }; causes: Cause[] }) {
  const [text, setText] = useState(""), [talk, setTalk] = useState<{ q: string; a?: string; bad?: string }[]>([]);
  const busy = talk.at(-1) ? !talk.at(-1)!.a && !talk.at(-1)!.bad : false;
  const ask = (q: string) => {
    if (busy || q.trim().length < 3) return;
    setText(""); setTalk((t) => [...t, { q }]);
    const end = (x: { a?: string; bad?: string }) => setTalk((t) => t.map((o, i) => (i === t.length - 1 ? { ...o, ...x } : o)));
    askAbout(q, asked, causes).then((a) => end({ a }), (e: Error) => end({ bad: e.name === "TimeoutError" ? "That took too long. Please try again." : e.message }));
  };
  return (
    <section className="mt-9 rounded-xl hx-soft px-5 py-5"><h2 className="hx text-[1.2rem]">Ask about this result</h2>
      <div aria-live="polite">{talk.map((t, i) => <div key={i} className="mt-4"><p className="font-bold">{t.q}</p>{t.a ? <div className="mt-1.5 space-y-2.5 text-base leading-relaxed">{t.a.split(/\n+/).filter(Boolean).map((l, k) => <p key={k}><Words used={new Set()}>{l.replace(/^[-*]\s*/, "\u2022 ")}</Words></p>)}</div> : <p className="mt-1.5 text-base text-foreground/65">{t.bad ?? "Thinking\u2026"}</p>}</div>)}</div>
      {!talk.length && <div className="mt-3 flex flex-wrap gap-2">{IDEAS.map((q) => <button key={q} type="button" onClick={() => ask(q)} className="rounded-lg bg-background px-3 py-1.5 text-[0.9375rem] font-semibold ring-1 ring-foreground/10 hover:text-primary hover:ring-primary">{q}</button>)}</div>}
      <form className="mt-4 flex items-center gap-2 rounded-lg bg-background p-1 pl-4 ring-1 ring-foreground/15 focus-within:ring-2 focus-within:ring-primary" onSubmit={(e) => { e.preventDefault(); ask(text.trim()); }}><label className="min-w-0 flex-1"><span className="sr-only">Your question</span><input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="Ask a question. Leave out names." className="h-10 w-full bg-transparent text-base outline-none" /></label><button type="submit" disabled={busy} aria-label="Send" className="flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-40"><Send className="h-4 w-4" aria-hidden /></button></form>
      <p className="mt-2.5 text-[0.875rem] text-foreground/60">Answers are written by AI and can be wrong. Do not use them instead of care.</p>
    </section>
  );
}
