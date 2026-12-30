import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, Search } from "lucide-react";
import { LeadStory, NewsRow, NewsTile } from "@/components/news/NewsCard";
import SectionTabs from "@/components/news/SectionTabs";
import { QUESTIONS_CATEGORY, QUESTION_GROUPS, newsPath, useNews, type News } from "@/lib/news";
import { SITE_URL, updateMetaTags } from "@/lib/seo";

const GROUPS = QUESTION_GROUPS as Record<string, string>;
const STEP = 18;
const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** The answers whose question, summary or subject has every word that was typed. */
export function matching(list: News[], typed: string) {
  const words = plain(typed).split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  return words.length ? list.filter((n) => { const t = plain(`${n.title} ${n.meta_description ?? ""} ${n.info.about}`); return words.every((w) => t.includes(w)); }) : list;
}

/** Common health questions, each with its own answer: laid out like the news, with a field to look one up. */
export default function Questions() {
  const [params] = useSearchParams();
  const asked = params.get("about") ?? "", group = asked in GROUPS ? asked : "";
  const all = useNews(1000, QUESTIONS_CATEGORY);
  const [typed, setTyped] = useState("");
  const [shown, setShown] = useState(STEP);
  useEffect(() => { setShown(STEP); }, [group, typed]);
  useEffect(() => {
    updateMetaTags({ title: `${group ? `Health questions: ${GROUPS[group]}` : "Common health questions answered"} | OmpathStudy`, description: "Clear answers to the health questions people ask most: symptoms, causes, treatment, normal values and when to see a doctor, with the sources of each answer.", url: `${SITE_URL}/questions${group ? `?about=${group}` : ""}`, type: "website" });
  }, [group]);
  const list = useMemo(() => matching((all ?? []).filter((n) => !group || n.info.group === group), typed), [all, group, typed]);
  const groups = Object.keys(GROUPS).filter((g) => (all ?? []).some((n) => n.info.group === g));
  const front = !typed.trim();

  return (
    <div className="mx-auto max-w-6xl px-5 pb-14 pt-6 sm:pt-8">
      <SectionTabs here="questions" />
      <div className="mb-8 lg:flex lg:items-center lg:justify-between lg:gap-8">
        <label className="flex h-12 w-full items-center gap-3 rounded-full border border-border bg-card px-5 focus-within:border-primary lg:order-2 lg:max-w-sm">
          <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="sr-only">Find a question</span>
          <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Find a question" className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" />
        </label>
        <nav aria-label="Kinds of questions" className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 lg:mt-0">
          {[["", "All"], ...groups.map((g) => [g, GROUPS[g]])].map(([key, label]) => <Link key={key} to={key ? `/questions?about=${key}` : "/questions"} replace aria-current={group === key ? "true" : undefined} className={`whitespace-nowrap rounded-full px-4 py-1.5 text-[0.9375rem] font-bold ${group === key ? "bg-[hsl(var(--ink))] text-white dark:bg-primary dark:text-primary-foreground" : "bg-muted text-foreground/80 hover:text-foreground"}`}>{label}</Link>)}
        </nav>
      </div>
      {!all ? (
        <div className="grid gap-10 lg:grid-cols-[1.45fr_1fr]" aria-hidden><div className="aspect-[3/2] animate-pulse rounded-xl bg-muted" /><div className="space-y-5">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-muted" />)}</div></div>
      ) : !list.length ? (
        <p className="py-14 text-center text-lg text-muted-foreground">{front ? "Nothing here yet." : `No answer matches \u201c${typed.trim()}\u201d.`} <Link to="/topics" className="font-bold text-primary hover:underline">Look in the medical topics</Link></p>
      ) : (
        <>
          {front && (
            <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[1.45fr_1fr]">
              <LeadStory item={list[0]} />
              <div className="divide-y divide-border border-t border-border lg:-mt-4 lg:border-t-0">{list.slice(1, 5).map((n) => <NewsRow key={n.id} item={n} />)}</div>
            </div>
          )}
          <div className={front ? "mt-10 grid gap-x-7 gap-y-10 border-t border-border pt-10 sm:grid-cols-2 lg:grid-cols-3" : "grid gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3"} hidden={front && list.length <= 5}>
            {list.slice(front ? 5 : 0, shown).map((n) => <NewsTile key={n.id} item={n} />)}
          </div>
          {list.length > shown && <div className="mt-10 text-center"><button type="button" onClick={() => setShown((n) => n + STEP)} className="rounded-full bg-primary px-7 py-3 text-base font-bold text-primary-foreground">Show more questions</button></div>}
          {front && list.length > 12 && (
            <section className="mt-14 border-t-2 border-foreground pt-3">
              <h2 className="font-serif text-2xl font-bold">All questions</h2>
              <ul className="mt-3 gap-x-10 sm:columns-2">{[...list].sort((a, b) => a.title.localeCompare(b.title)).map((n) => <li key={n.id} className="break-inside-avoid border-b border-border"><Link to={newsPath(n)} className="flex items-center justify-between gap-3 py-3 text-[1.0625rem] font-semibold leading-snug hover:text-primary">{n.title}<ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /></Link></li>)}</ul>
            </section>
          )}
          <p className="mt-10 border-l-[3px] border-primary pl-4 text-base leading-relaxed text-muted-foreground">These answers are for information and study. They do not replace advice from a health worker who knows you. In an emergency, go to the nearest hospital.</p>
        </>
      )}
    </div>
  );
}
