import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

type Entry = { s: string; t: string[] };
let memo: Promise<Record<string, Entry>> | null = null;
const load = () => (memo ??= import("@/data/pageSummaries.json").then((m) => (m.default ?? m) as Record<string, Entry>).catch(() => ({})));

/** Drops the filler a writer puts around the facts ("The page explains…", "Understanding this is essential for…"). */
export function plainSummary(text: string): string {
  const parts = text.split(/(?<=[.!?])\s+(?=[A-Z])/);
  const kept = parts.filter((x) => !/^(?:(?:understanding|mastery of|mastering|knowledge of|knowing|recogni[sz]ing|familiarity with)\b.*\b(?:essential|crucial|critical|vital|important|key|fundamental|helps?|allows?|enables?|supports?|underpins?|guides?|prepares?|equips?|aids?|improves?)\b|this (?:knowledge|understanding|information|content|material)\b|it (?:equips|prepares) )/i.test(x));
  const t = (kept.length ? kept : parts).join(" ").replace(/^(?:the|this) (?:page|guide|note|article|material|document|content|section)\s+(?=[a-z]+s\b)/i, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * "In a nutshell": three lines on what a page teaches and its key terms, written once for each note and blog.
 * Renders nothing until the page has one (they are written a few every morning).
 */
export default function PageSummary({ id, minutes, className = "" }: { id: string; minutes?: number; className?: string }) {
  const [entry, setEntry] = useState<Entry | null>(null);
  useEffect(() => { let on = true; void load().then((all) => on && setEntry(all[id] ?? null)); return () => { on = false; }; }, [id]);
  if (!entry && !minutes) return null;
  return (
    <div className={className}>
      {entry && (
        <>
          <p className="text-sm font-bold text-primary">In a nutshell{minutes ? ` · ${minutes} min read` : ""}</p>
          <p className="mt-1.5 max-w-[68ch] text-[17px] leading-[1.65] text-foreground/85">{plainSummary(entry.s)}</p>
          {entry.t.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-x-2 gap-y-1.5 text-sm">
              {entry.t.map((t) => <Link key={t} to={`/search?q=${encodeURIComponent(t)}`} className="rounded-full border border-border px-3 py-1 font-semibold text-foreground/80 transition hover:border-primary/60 hover:text-primary">{t}</Link>)}
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** The same lines for the top of a page: at most two sentences, or nothing while they load or when there are none. */
export function usePageSummary(id: string): string {
  const [text, setText] = useState("");
  useEffect(() => { let on = true; setText(""); if (id) void load().then((all) => { if (on && all[id]) setText(plainSummary(all[id].s).split(/(?<=[.!?])\s+(?=[A-Z])/).slice(0, 2).join(" ")); }); return () => { on = false; }; }, [id]);
  return text;
}
