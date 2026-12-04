import { useMemo, useState } from "react";
import { ChevronDown, Eye, Lock } from "lucide-react";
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

/** A numbered SAQ/LAQ rendered like the published blog paper cards. */
function PaperQuestionCard({ item, onClick }: { item: SaqItem; onClick: React.MouseEventHandler }) {
  const [open, setOpen] = useState(false);
  const access = useAccess();
  const locked = !access.canReveal;
  const questionHtml = useMemo(() => mdToHtml(item.stem, { skipTitle: true }).html, [item.stem]);
  const answerHtml = useMemo(() => linkDrugs(mdToHtml(item.answer, { skipTitle: true }).html, DRUGS).html, [item.answer]);
  return (
    <article className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 px-1 text-xs font-bold text-primary">{item.n}</span>
        <div className="note-body min-w-0 flex-1 text-foreground" dangerouslySetInnerHTML={{ __html: questionHtml }} />
      </div>
      {item.answer && (
        <div className="mt-3">
          <button type="button" onClick={() => locked ? openSubscribePrompt("Subscribe or restore your pass to reveal this model answer.") : setOpen((v) => !v)} aria-expanded={!locked && open} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/5 px-3 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400">
            {locked ? <Lock className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {locked ? "Reveal (subscribers)" : open ? "Hide answer" : "Reveal answer"}
            {!locked && <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />}
          </button>
          {open && !locked && <div className="note-body mt-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-[15px] leading-7" onClick={onClick} dangerouslySetInnerHTML={{ __html: answerHtml }} />}
        </div>
      )}
    </article>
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
            <div className="mt-6 space-y-4">
              {cards.map((item, i) => (
                <div key={item.n + "-" + i}>
                  {item.sectionBefore && <h2 className="mb-3 mt-8 border-b border-border pb-2 font-serif text-xl font-bold text-foreground">{item.sectionBefore.replace(/^#{1,2}\s+/, "")}</h2>}
                  <PaperQuestionCard item={item} onClick={onClick} />
                </div>
              ))}
            </div>
            {outro && <div className="mt-8"><PaperParts text={outro} onClick={onClick} /></div>}
          </>
        );
      })() : <PaperParts text={text} onClick={onClick} skipTitle />}
    </>
  );
}
