import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import PageBand from "@/components/PageBand";
import { openAI } from "@/lib/aiEvents";
import { updateMetaTags } from "@/lib/seo";

const ASKS: [string, string[]][] = [
  ["Find something", ["I need notes on psychiatry", "Show me Year 4 paediatrics past papers", "MCQs on heart failure"]],
  ["Understand a topic", ["Explain nephrotic and nephritic syndrome side by side", "Why does DKA cause low potassium after treatment?", "Teach me how to read an ECG step by step"]],
  ["Get ready for an exam", ["Ask me five questions on acute abdomen", "What should I revise first for internal medicine?", "Give me a mnemonic for causes of pancreatitis"]],
];

/** /ai: a page you can link to or bookmark. With ?q= it asks that question straight away. */
export default function OmpathAIPage() {
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  const [ask, setAsk] = useState("");
  useEffect(() => {
    updateMetaTags({ title: "Ompath AI: ask your study notes", description: "Ask for notes, past papers or files and get answers from every note on Ompath Study." });
    if (!q) return;
    const t = window.setTimeout(() => openAI(q), 150);
    return () => window.clearTimeout(t);
  }, [q]);
  return (
    <main className="pb-16">
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Ompath AI" }]}
        title="Ask Ompath AI"
        lead="Type what you need in your own words. It searches every note, past paper and question set here, and answers from them."
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        <form onSubmit={(e) => { e.preventDefault(); openAI(ask.trim()); setAsk(""); }} className="flex max-w-3xl flex-col gap-3 sm:flex-row">
          <input value={ask} onChange={(e) => setAsk(e.target.value)} aria-label="Your question" placeholder="For example, causes of jaundice in a newborn" className="h-12 w-full min-w-0 shrink-0 rounded-xl sm:w-auto sm:flex-1 sm:shrink border border-border bg-card px-4 text-[15px] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30" />
          <button type="submit" className="h-12 rounded-xl bg-primary px-6 font-bold text-primary-foreground hover:opacity-90">Ask</button>
        </form>
        <p className="mt-2 hidden text-sm text-muted-foreground sm:block">You can open it on any page with Ctrl + J.</p>
        <div className="mt-10 grid gap-x-10 gap-y-9 md:grid-cols-3">
          {ASKS.map(([title, list]) => (
            <section key={title}>
              <h2 className="font-serif text-2xl font-bold">{title}</h2>
              <ul className="mt-3 border-t border-border">
                {list.map((x) => <li key={x} className="border-b border-border"><button type="button" onClick={() => openAI(x)} className="group flex w-full items-center justify-between gap-3 py-3.5 text-left text-[15px] font-semibold hover:text-primary">{x}<ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden /></button></li>)}
              </ul>
            </section>
          ))}
        </div>
        <p className="mt-10 text-sm text-muted-foreground">It can make mistakes, so check anything important against your notes. To look around yourself, try <Link to="/topics" className="font-semibold text-primary underline-offset-4 hover:underline">topics A to Z</Link> or <Link to="/search" className="font-semibold text-primary underline-offset-4 hover:underline">search</Link>.</p>
      </div>
    </main>
  );
}
