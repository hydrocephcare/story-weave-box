import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LeadStory, NewsRow, NewsTile } from "@/components/news/NewsCard";
import SectionTabs from "@/components/news/SectionTabs";
import { SECTIONS, placeOf, useFeed, type News as Report } from "@/lib/news";
import { SITE_URL, updateMetaTags } from "@/lib/seo";

const ABOUT: Record<string, string> = {
  "": "Outbreaks, health policy and medical training in Kenya, Africa and the world, explained in plain language for students and the public.",
  kenya: "Outbreaks, hospitals, health policy and prevention in Kenya.",
  africa: "What is happening across the continent and why it matters here.",
  world: "Global health events, explained for readers in Kenya.",
  health: "Common conditions explained in plain language: signs, treatment and prevention.",
  training: "Medical schools, entry requirements, internship, licensing and careers.",
};
const NAMES: Record<string, string> = { ...SECTIONS, training: "Careers" };

function Waiting({ tiles }: { tiles?: boolean }) {
  const box = (i: number) => <div key={i} aria-hidden><div className="aspect-[3/2] animate-pulse rounded-xl bg-muted" /><div className="mt-3 h-5 w-11/12 animate-pulse rounded bg-muted" /><div className="mt-2 h-5 w-2/3 animate-pulse rounded bg-muted" /></div>;
  if (tiles) return <>{[0, 1, 2].map(box)}</>;
  return <div className="grid gap-10 lg:grid-cols-[1.45fr_1fr]">{box(0)}<div className="space-y-5">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-muted" />)}</div></div>;
}

/** All health reports in one list, newest first, narrowed by tags. More are loaded as the reader scrolls. */
export default function News() {
  const [params] = useSearchParams();
  const asked = params.get("place") || params.get("section") || "";
  const tag = asked === "all" ? "" : asked;
  const { list, end, failed, more } = useFeed(tag);
  const [places, setPlaces] = useState<string[]>([]);
  const foot = useRef<HTMLDivElement>(null);
  const name = NAMES[tag] ?? tag;

  useEffect(() => {
    updateMetaTags({ title: tag ? `Health news: ${name} | OmpathStudy` : "Health news for Kenya and the world | OmpathStudy", description: ABOUT[tag] ?? `Health news from ${name}, explained in plain language.`, url: `${SITE_URL}/news${tag in SECTIONS ? `?section=${tag}` : ""}`, type: "website" });
  }, [tag, name]);
  // countries in the news, in the order they were last reported on
  useEffect(() => { if (!tag && list) setPlaces([...new Set(list.map((n: Report) => placeOf(n)).filter((p) => p && p !== "Kenya"))].slice(0, 6)); }, [tag, list]);
  useEffect(() => {
    if (!foot.current || end || failed || !list) return;
    const seen = new IntersectionObserver((e) => { if (e[0].isIntersecting) more(); }, { rootMargin: "900px" });
    seen.observe(foot.current);
    return () => seen.disconnect();
  }, [end, failed, list, more]);

  const chips = useMemo(() => {
    const extra = tag && !(tag in SECTIONS) && !places.includes(tag) ? [tag, ...places] : places;
    return [["", "All", "/news"], ...Object.keys(SECTIONS).map((k) => [k, NAMES[k], `/news?section=${k}`]), ...extra.map((p) => [p, p, `/news?place=${encodeURIComponent(p)}`])];
  }, [places, tag]);

  return (
    <div className="mx-auto max-w-6xl px-5 pb-14 pt-6 sm:pt-8">
      <SectionTabs here="news" />
      <nav aria-label="Tags" className="-mx-5 mb-7 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {chips.map(([key, label, to]) => <Link key={key} to={to} replace aria-current={tag === key ? "true" : undefined} className={`whitespace-nowrap rounded-full px-4 py-1.5 text-[0.9375rem] font-bold ${tag === key ? "bg-[hsl(var(--ink))] text-white dark:bg-primary dark:text-primary-foreground" : "bg-muted text-foreground/80 hover:text-foreground"}`}>{label}</Link>)}
      </nav>
      {!list ? <Waiting /> : list.length ? (
        <>
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[1.45fr_1fr]">
            <LeadStory item={list[0]} />
            <div className="divide-y divide-border border-t border-border lg:-mt-4 lg:border-t-0">{list.slice(1, 5).map((n) => <NewsRow key={n.id} item={n} />)}</div>
          </div>
          {list.length > 5 && (
            <div className="mt-10 grid gap-x-7 gap-y-10 border-t border-border pt-10 sm:grid-cols-2 lg:grid-cols-3">
              {list.slice(5).map((n) => <NewsTile key={n.id} item={n} />)}
              {!end && !failed && <Waiting tiles />}
            </div>
          )}
        </>
      ) : !failed && <p className="py-14 text-center text-lg text-muted-foreground">Nothing here yet. <Link to="/news" className="font-bold text-primary hover:underline">See all news</Link></p>}
      {failed && <p className="py-10 text-center text-lg text-muted-foreground">The news could not be loaded. <button type="button" onClick={more} className="font-bold text-primary hover:underline">Try again</button></p>}
      <div ref={foot} aria-hidden />
    </div>
  );
}
