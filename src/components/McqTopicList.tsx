import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown } from "lucide-react";
import type { CatalogRow } from "@/lib/examMeta";
import { mcqTopics } from "@/lib/mcqTopics";

const FEW = 8;
/** The topics of one unit, each with its question sets. A topic with one set opens it; one with more unfolds. */
export default function McqTopicList({ sets, nameOf, pathOf, heading, all = false }: { sets: CatalogRow[]; nameOf: (r: CatalogRow) => string; pathOf: (r: CatalogRow) => string; heading?: string; all?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const [more, setMore] = useState(all);
  const topics = mcqTopics(sets, nameOf), shown = more ? topics : topics.slice(0, FEW);
  const count = (list: CatalogRow[]) => list.reduce((n, r) => n + r.question_count, 0);
  const line = "group flex w-full items-center gap-4 py-3.5 text-left";
  const inside = (title: string, list: CatalogRow[]) => <span className="min-w-0 flex-1"><span className="block text-base font-semibold leading-snug group-hover:text-primary">{title}</span><span className="mt-0.5 block text-sm text-muted-foreground">{count(list)} questions{list.length > 1 ? ` in ${list.length} sets` : ""}</span></span>;
  return (
    <section className={heading ? "mt-10" : ""}>
      {heading && <div className="border-t-2 border-foreground pt-3"><h2 className="font-serif text-2xl font-bold">{heading}</h2><p className="text-base text-muted-foreground">{topics.length} {topics.length === 1 ? "topic" : "topics"}, {count(sets).toLocaleString()} questions</p></div>}
      <ul className="grid gap-x-12 md:grid-cols-2">
        {shown.map((t) => (
          <li key={t.id} className="border-b border-border/70">
            {t.items.length === 1 ? (
              <Link to={pathOf(t.items[0])} className={line}>{inside(t.title, t.items)}<ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/50 group-hover:text-primary" aria-hidden /></Link>
            ) : (
              <>
                <button type="button" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? null : t.id)} className={line}>{inside(t.title, t.items)}<ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${open === t.id ? "rotate-180" : ""}`} aria-hidden /></button>
                {open === t.id && <ul className="mb-3 border-l-2 border-primary pl-4">{t.items.map((r) => <li key={r.id}><Link to={pathOf(r)} className="flex items-baseline justify-between gap-4 py-2 text-base hover:text-primary"><span>{nameOf(r)}</span><span className="shrink-0 text-sm text-muted-foreground">{r.question_count} MCQs</span></Link></li>)}</ul>}
              </>
            )}
          </li>
        ))}
      </ul>
      {topics.length > shown.length && <button type="button" onClick={() => setMore(true)} className="mt-3 text-base font-bold text-primary hover:underline">Show all {topics.length} topics</button>}
    </section>
  );
}
