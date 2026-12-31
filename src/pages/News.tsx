import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LeadStory, NewsRow, NewsTile } from "@/components/news/NewsCard";
import { wrap } from "@/components/health/HealthShell";
import { cn } from "@/lib/utils";
import { SECTIONS, placeOf, useFeed, type News as Report } from "@/lib/news";
import { SITE_URL, updateMetaTags } from "@/lib/seo";

const ABOUT: Record<string, string> = {
  "": "Outbreaks, health policy and medical training around the world, explained in plain language.",
  kenya: "Outbreaks, hospitals, health policy and prevention in Kenya.",
  africa: "What is happening across the continent and why it matters.",
  world: "Global health events, explained in plain language.",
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
    updateMetaTags({ title: tag ? `Health news: ${name} | OmpathStudy` : "World health news, explained | OmpathStudy", description: ABOUT[tag] ?? `Health news from ${name}, explained in plain language.`, url: `${SITE_URL}/news${tag in SECTIONS ? `?section=${tag}` : ""}`, type: "website" });
  }, [tag, name]);
  // countries in the news, in the order they were last reported on
  useEffect(() => { if (!tag && list) setPlaces([...new Set(list.map((n: Report) => placeOf(n)).filter((p) => p))].slice(0, 6)); }, [tag, list]);
  useEffect(() => {
    if (!foot.current || end || failed || !list) return;
    const seen = new IntersectionObserver((e) => { if (e[0].isIntersecting) more(); }, { rootMargin: "900px" });
    seen.observe(foot.current);
    return () => seen.disconnect();
  }, [end, failed, list, more]);

  const chips = useMemo(() => {
    const extra = tag && !(tag in SECTIONS) && !places.includes(tag) ? [tag, ...places] : places;
    return [["", "All", "/news"], ...Object.keys(SECTIONS).filter((k) => k !== "kenya" || k === tag).map((k) => [k, NAMES[k], `/news?section=${k}`]), ...extra.map((p) => [p, p, `/news?place=${encodeURIComponent(p)}`])];
  }, [places, tag]);

  return (
    <div className={cn("site-health", wrap, "pb-24 pt-10 sm:pt-20")}>
      <h1 className="hx mb-9 text-[2.9rem] leading-[1.04] sm:mb-12 sm:text-[5rem]">{tag ? name : "Health news"}</h1>
      <nav aria-label="Tags" className="-mx-6 mb-10 flex gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none] sm:mx-0 sm:mb-14 sm:flex-wrap sm:px-0">
        {chips.map(([key, label, to]) => <Link key={key} to={to} replace aria-current={tag === key ? "true" : undefined} className={`inline-flex h-12 shrink-0 items-center whitespace-nowrap rounded-full px-6 text-lg font-bold transition-colors ${tag === key ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] hover:bg-foreground/[0.1]"}`}>{label}</Link>)}
      </nav>
      {!list ? <Waiting /> : list.length ? (
        <>
          <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[1.6fr_1fr]">
            <LeadStory item={list[0]} />
            <div className="space-y-3 lg:-mt-4">{list.slice(1, 5).map((n) => <NewsRow key={n.id} item={n} />)}</div>
          </div>
          {list.length > 5 && (
            <div className="mt-20 grid gap-x-10 gap-y-16 sm:mt-28 sm:grid-cols-2 lg:grid-cols-3">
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
