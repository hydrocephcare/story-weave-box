import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Plus } from "lucide-react";
import { pictureAt } from "@/components/news/NewsCard";
import { KISWAHILI_CATEGORY, KISWAHILI_GROUPS, QUESTION_GROUPS, newsPath, type News } from "@/lib/news";
import { cn } from "@/lib/utils";

const groupOf = (n: News) => ((n.category === KISWAHILI_CATEGORY ? KISWAHILI_GROUPS : QUESTION_GROUPS) as Record<string, string>)[n.info.group] ?? "";
const wide = () => window.matchMedia("(min-width: 1024px)").matches;

function Answer({ item, picture }: { item: News; picture: boolean }) {
  const sw = item.category === KISWAHILI_CATEGORY;
  return (
    <div lang={sw ? "sw" : undefined}>
      {picture && item.cover_image_url && <img src={pictureAt(item.cover_image_url, 960)} onError={(e) => { if (e.currentTarget.src !== item.cover_image_url) e.currentTarget.src = item.cover_image_url!; }} alt="" loading="lazy" decoding="async" className="aspect-[16/9] w-full bg-white/10 object-cover" />}
      <div className="px-5 py-5 sm:px-7 sm:py-6">
        <p className="text-[1.15rem] leading-relaxed">{item.meta_description}</p>
        {item.info.key.length > 0 && <ul className="mt-4 space-y-2 border-t border-white/20 pt-4">{item.info.key.slice(0, 3).map((k) => <li key={k} className="flex gap-3 text-base leading-relaxed text-white/85"><span className="mt-[0.65rem] h-1.5 w-1.5 shrink-0 rounded-full bg-[hsl(var(--highlight))]" aria-hidden />{k}</li>)}</ul>}
        <Link to={newsPath(item)} className="mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-base font-bold text-[hsl(var(--ink))] hover:opacity-90">{sw ? "Soma jibu lote" : "Read the full answer"}<ArrowRight className="h-4 w-4" aria-hidden /></Link>
      </div>
    </div>
  );
}

/** Questions as a board: the question on the left, its direct answer beside it at once. On a phone the answer opens under the question. */
export default function AskBoard({ items, level = 2 }: { items: News[]; level?: 2 | 3 }) {
  const [at, setAt] = useState<string | null>(null);
  const first = items[0]?.id;
  useEffect(() => { setAt(null); }, [first]);
  const active = items.find((n) => n.id === at) ?? items[0], H = `h${level}` as "h2" | "h3";
  if (!active) return null;
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:gap-12">
      <ul className="border-t border-border">
        {items.map((n) => {
          const open = at === n.id, lit = active.id === n.id;
          return (
            <li key={n.id} className="border-b border-border">
              <Link to={newsPath(n)} aria-expanded={open} onMouseEnter={() => { if (wide()) setAt(n.id); }} onFocus={() => { if (wide()) setAt(n.id); }} onClick={(e) => { if (!wide() && !e.metaKey && !e.ctrlKey) { e.preventDefault(); setAt(open ? null : n.id); } }} className={cn("group relative flex items-start gap-4 py-5 transition-[padding] lg:py-[1.15rem]", lit && "lg:pl-5")}>
                <span aria-hidden className={cn("absolute inset-y-3 left-0 hidden w-1 rounded-full bg-primary lg:block", !lit && "opacity-0")} />
                <span className="min-w-0 flex-1">
                  <H className={cn("text-balance font-serif text-[1.35rem] font-bold leading-snug sm:text-[1.6rem]", lit ? "lg:text-primary" : "group-hover:text-primary")}>{n.title}</H>
                  <span className="mt-1 block text-base text-muted-foreground">{groupOf(n)}</span>
                </span>
                <Plus aria-hidden className={cn("mt-1 h-6 w-6 shrink-0 text-primary transition-transform lg:hidden", open && "rotate-45")} />
              </Link>
              {open && <div className="mb-5 overflow-hidden rounded-2xl bg-[hsl(var(--ink))] text-white lg:hidden"><Answer item={n} picture /></div>}
            </li>
          );
        })}
      </ul>
      <div className="hidden lg:block"><div className="sticky top-24 overflow-hidden rounded-2xl bg-[hsl(var(--ink))] text-white"><Answer key={active.id} item={active} picture /></div></div>
    </div>
  );
}
