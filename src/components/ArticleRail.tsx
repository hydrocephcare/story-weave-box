import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowUp } from "lucide-react";
import PictureThumb from "@/components/PictureThumb";
import type { Related } from "@/components/RelatedReading";
import { useScrollSpy } from "@/hooks/useScrollSpy";
import { tidyTitle } from "@/lib/examMeta";
import { usePictures } from "@/lib/pictures";
import { useReadNext, type About } from "@/lib/readNext";

type Item = { id: string; t: string };

/** The grid every article uses: the side column, then a text column of a comfortable reading width. */
export const railGrid = "lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-11 xl:gap-14";
/** Topic pages and notes: the words start at the left edge, under the title, and the side column stands on the right. */
export const articleGrid = "topic-report lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-14 [&>aside]:lg:order-last";

/**
 * The side column of an article. It follows the reader the whole way down, so there is never a blank strip:
 * the sections of this page (the current one marked), then what to read next.
 */
export default function ArticleRail({ items, next: linked = [], here, about }: { items: Item[]; next?: Related[]; here?: string; /** the page being read: the list is then ranked for it */ about?: About }) {
  const next = useReadNext(about, linked);
  const spy = useScrollSpy(items.map((x) => x.id));
  const list = useRef<HTMLElement>(null);
  // a long list scrolls by itself, so the section being read is always in sight
  useEffect(() => {
    const box = list.current, on = box?.querySelector<HTMLElement>("[aria-current]");
    if (box && on) box.scrollTo({ top: on.offsetTop - box.offsetTop - box.clientHeight / 2 + on.clientHeight / 2, behavior: "smooth" });
  }, [spy.active]);
  const article = usePictures("article"), topic = usePictures("topic"), mcq = usePictures("mcq"), essay = usePictures("essay"), flashcard = usePictures("flashcard");
  const get = { article, topic, mcq, essay, flashcard };
  const seen = new Set([here?.toLowerCase()]);
  const more = next.filter((x) => { const k = x.title?.toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(0, items.length > 7 ? 3 : 5);
  return (
    <aside className="hidden lg:block print:hidden">
      <div className="sticky top-20 flex h-[calc(100dvh-6rem)] flex-col">
        {items.length > 1 && (
          <nav ref={list} aria-label="On this page" className="min-h-0 shrink overflow-y-auto [scrollbar-width:thin]">
            <p className="pb-2 font-serif text-xl font-bold">On this page</p>
            <ul className="border-l border-border">
              {items.map((x) => <li key={x.id}><a href={`#${x.id}`} aria-current={spy.active === x.id ? "location" : undefined} className={`-ml-px block border-l-[3px] py-[0.4rem] pl-3.5 pr-1 text-base leading-snug transition-colors ${spy.active === x.id ? "border-primary font-bold text-primary" : "border-transparent text-foreground/75 hover:border-primary/40 hover:text-foreground"}`}>{x.t}</a></li>)}
            </ul>
          </nav>
        )}
        {more.length > 0 && (
          <nav aria-label="Read next" className="mt-6 shrink-0 border-t border-border pt-4">
            <p className="font-serif text-xl font-bold">Read next</p>
            <ul className="mt-1.5">
              {more.map((x) => <li key={x.to}><Link to={x.to} className="group flex items-center gap-3 py-2"><PictureThumb picture={get[x.kind]?.(x.id) ?? null} title={x.title} className="h-11 w-11" /><span className="line-clamp-3 text-[15px] font-semibold leading-snug group-hover:text-primary">{tidyTitle(x.title)}</span></Link></li>)}
            </ul>
          </nav>
        )}
        <div className="mt-auto shrink-0 pt-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={spy.progress} aria-valuemin={0} aria-valuemax={100} aria-label="How far down this page you are"><div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${spy.progress}%` }} /></div>
          <p className="mt-2 flex items-center justify-between text-sm font-semibold text-muted-foreground"><span>{spy.progress}% read</span><button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="inline-flex items-center gap-1 hover:text-primary"><ArrowUp className="h-3.5 w-3.5" aria-hidden /> Top</button></p>
        </div>
      </div>
    </aside>
  );
}
