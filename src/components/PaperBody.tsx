import { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Eye, Lock } from "lucide-react";
import { useAccess } from "@/lib/access";
import { openSubscribePrompt } from "@/lib/subscribe-prompt";
import { SubscribeModal } from "@/components/SubscribeModal";
import { mdToHtml } from "@/lib/miniMarkdown";
import { splitPaper } from "@/lib/paperAnswers";
import { linkDrugs } from "@/lib/noteLinks";
import { parseSaq, type SaqItem } from "@/lib/essayPaper";
import drugIndex from "@/data/drugIndex.json";

interface DrugEntry { id: string; name: string; terms: string[] }
const DRUGS = drugIndex as DrugEntry[];

/** The answer to one question, behind the site's usual Reveal button: locked for guests, open to subscribers. */
function AnswerReveal({ html, onClick }: { html: string; onClick: React.MouseEventHandler }) {
  const [open, setOpen] = useState(false);
  const access = useAccess();
  const locked = !access.canReveal;
  return (
    <div className="not-prose my-1.5 print:hidden">
      <button
        type="button"
        onClick={() => (locked ? openSubscribePrompt("Subscribe or restore your pass to reveal this answer.") : setOpen((v) => !v))}
        aria-expanded={!locked && open}
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/5 px-3 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
      >
        {locked ? <Lock className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        {locked ? "Reveal (subscribers)" : open ? "Hide answer" : "Reveal answer"}
        {!locked && <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />}
      </button>
      {/* The answer is only put on the page once a subscriber opens it. */}
      {open && !locked && <div className="note-body mt-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-[15px] leading-7" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />}
    </div>
  );
}

/** Written questions use the same one-question-at-a-time practice flow as the MCQ reader. */
function WrittenQuestionSession({ items, onClick }: { items: (SaqItem & { sectionBefore?: string })[]; onClick: React.MouseEventHandler }) {
  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<Record<number, string>>({});
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const access = useAccess();
  const locked = !access.canReveal;
  const item = items[index];
  const attempted = Object.values(responses).filter((value) => value.trim()).length;
  const questionHtml = useMemo(() => mdToHtml(item?.stem || "", { skipTitle: true }).html, [item?.stem]);
  const answerHtml = useMemo(() => linkDrugs(mdToHtml(item?.answer || "", { skipTitle: true }).html, DRUGS).html, [item?.answer]);
  if (!item) return null;
  return (
    <section className="space-y-4" aria-label="Written question practice">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Written practice · Section B/C</p><h3 className="mt-1 font-serif text-lg font-bold text-foreground">Question {index + 1} of {items.length}</h3></div>
        <span className="rounded-full border border-border px-3 py-1 text-xs font-semibold text-muted-foreground">{attempted} attempted</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: ((index + 1) / items.length * 100) + "%" }} /></div>
      <article className="rounded-2xl border border-border bg-card p-4 sm:p-6">
        {item.sectionBefore && <p className="mb-3 border-b border-border pb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">{item.sectionBefore.replace(/^#{1,2}\s+/, "")}</p>}
        <div className="flex items-start gap-3">
          <span className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full border border-border text-xs font-bold text-foreground">{item.n}</span>
          <div className="note-body min-w-0 flex-1 text-[15px] leading-7 text-foreground" onClick={onClick} dangerouslySetInnerHTML={{ __html: questionHtml }} />
        </div>
        {item.marks ? <p className="mt-3 text-right text-xs font-semibold text-muted-foreground">{item.marks} marks</p> : null}
        <div className="mt-5">
          <label className="mb-2 block text-xs font-bold text-foreground" htmlFor={"written-response-" + index}>Your answer</label>
          <textarea id={"written-response-" + index} rows={7} value={responses[index] || ""} onChange={(e) => setResponses((old) => ({ ...old, [index]: e.target.value }))} placeholder="Structure your answer in points. Include the key facts, mechanisms and clinical reasoning…" className="w-full resize-y rounded-xl border border-input bg-background px-3 py-3 text-sm leading-6 outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/15" />
        </div>
        {item.answer && <div className="mt-4 border-t border-border pt-4">
          <button type="button" onClick={() => locked ? openSubscribePrompt("Subscribe or restore your pass to reveal this model answer.") : setRevealed((old) => ({ ...old, [index]: !old[index] }))} aria-expanded={!locked && Boolean(revealed[index])} className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-bold text-foreground transition-colors hover:border-primary hover:bg-muted">
            {locked ? <Lock className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {locked ? "Reveal model answer (subscribers)" : revealed[index] ? "Hide model answer" : "Reveal model answer"}
            {!locked && <ChevronDown className={"h-3.5 w-3.5 transition-transform " + (revealed[index] ? "rotate-180" : "")} />}
          </button>
          {revealed[index] && !locked && <div className="note-body mt-3 rounded-xl border border-border bg-muted/35 p-4 text-sm leading-7 text-foreground" onClick={onClick} dangerouslySetInnerHTML={{ __html: answerHtml }} />}
        </div>}
      </article>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" disabled={index === 0} onClick={() => setIndex((n) => Math.max(0, n - 1))} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft className="h-4 w-4" /> Previous</button>
        <div className="flex flex-wrap items-center justify-center gap-1" aria-label="Question navigation">
          {items.map((q, i) => <button key={q.n + "-" + i} type="button" onClick={() => setIndex(i)} aria-label={"Go to question " + (i + 1)} aria-current={i === index ? "step" : undefined} className={"h-8 min-w-8 rounded-md border px-2 text-[11px] font-semibold transition-colors " + (i === index ? "border-foreground bg-foreground text-background" : responses[i]?.trim() ? "border-primary/50 bg-primary/5 text-foreground" : "border-border text-muted-foreground hover:bg-muted")}>{i + 1}</button>)}
        </div>
        <button type="button" disabled={index === items.length - 1} onClick={() => setIndex((n) => Math.min(items.length - 1, n + 1))} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40">Next <ChevronRight className="h-4 w-4" /></button>
      </div>
      <p className="text-center text-[11px] text-muted-foreground">Write your response first, then compare it with the model answer. Written answers are self-assessed; they are not automatically marked.</p>
    </section>
  );
}

/** Render visible paper questions through the same structured Markdown question renderer used by study notes. */
function PaperParts({ text, onClick, skipTitle = false }: { text: string; onClick: React.MouseEventHandler; skipTitle?: boolean }) {
  const parts = useMemo(() => splitPaper(text), [text]);
  return (
    <>
      {parts.map((part, index) => {
        if (part.hidden) {
          const html = linkDrugs(mdToHtml(part.text, { skipTitle: skipTitle && index === 0 }).html, DRUGS).html;
          return <AnswerReveal key={index} html={html} onClick={onClick} />;
        }
        const html = mdToHtml(part.text, { skipTitle: skipTitle && index === 0, questions: true }).html;
        return <article key={index} className="note-body paper-body mt-2" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </>
  );
}

/** A past paper: every question is always visible, every answer sits behind Reveal. */
export default function PaperBody({ text, onClick, showSubscribeModal = true }: { text: string; onClick: React.MouseEventHandler; showSubscribeModal?: boolean }) {
  const structured = useMemo(() => parseSaq(text), [text]);
  const access = useAccess();
  return (
    <>
      {/* Reveal asks for the subscribe prompt through a global event; something must be mounted to show it. */}
      {showSubscribeModal && <SubscribeModal settings={access.settings} loading={access.loading} onUnlocked={access.applyPass} />}
      {structured ? (() => {
        let nextSection = "";
        let outro = "";
        const cards = structured.items.map((item) => {
          let answer = item.answer;
          const section = answer.match(/(?:^|\n)(#{1,2}\s+Section\s+[A-Z][^\n]*)\s*(?:\n|$)/i);
          const sectionBefore = nextSection;
          nextSection = section?.[1]?.trim() || "";
          if (section) answer = answer.replace(section[0], "\n").trim();
          const tail = answer.search(/(?:^|\n)(#{1,2}\s+(?:High-yield|Suggested final revision|References and clinical guidance)[^\n]*)/i);
          if (tail >= 0) { outro = answer.slice(tail).trim(); answer = answer.slice(0, tail).trim(); }
          return { ...item, answer, sectionBefore };
        });
        
        
        return (
          <>
            {structured.intro && <PaperParts text={structured.intro} onClick={onClick} skipTitle />}
            <div className="mt-6">
              <WrittenQuestionSession items={cards} onClick={onClick} />
            </div>
            {outro && <div className="mt-8"><PaperParts text={outro} onClick={onClick} /></div>}
          </>
        );
      })() : <PaperParts text={text} onClick={onClick} skipTitle />}
    </>
  );
}
