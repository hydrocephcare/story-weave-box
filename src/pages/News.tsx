import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronDown, ExternalLink, Globe2 } from "lucide-react";
import LocalAlerts from "@/components/health/LocalAlerts";
import NearYou from "@/components/health/NearYou";
import { More, h2, wrap } from "@/components/health/HealthShell";
import { LeadStory, NewsLine, NewsRow, NewsTile } from "@/components/news/NewsCard";
import { useCountry } from "@/health/country";
import { outbreaksNow } from "@/lib/healthNow.js";
import { REGIONS, isFrom, newsAge, useFeed, type News as Report } from "@/lib/news";
import { forReader } from "@/lib/forReader.js";
import { newsHead } from "@/lib/newsHead.js";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { PLACES, placeNamed } from "@/lib/world.js";

const TABS: [string, string][] = [["", "Top stories"], ...Object.entries(REGIONS), ["health", "Health guides"], ["training", "Careers"]];
const toPlace = (p: string) => (p in REGIONS ? `/news?region=${p}` : `/news?place=${encodeURIComponent(p)}`);
const STUDY = /\b(stud(y|ies)|trials?|research(ers)?|scientists|treatment|therapy|drugs?|vaccines?|new way|inhibitor|test)\b/i;
const today = () => new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function Waiting() {
  const box = (i: number) => <div key={i}><div className="aspect-[3/2] animate-pulse rounded-xl bg-muted" /><div className="mt-3 h-5 w-11/12 animate-pulse rounded bg-muted" /><div className="mt-2 h-5 w-2/3 animate-pulse rounded bg-muted" /></div>;
  return <div aria-hidden className="grid gap-10 lg:grid-cols-[1.5fr_1fr]">{box(0)}<div className="space-y-5">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />)}</div></div>;
}

function Block({ title, to, all = "See all", soft, children }: { title: string; to?: string; all?: string; soft?: boolean; children: ReactNode }) {
  return <section className={cn("py-9 sm:py-12", soft && "hx-soft")}><div className={wrap}><div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t-2 border-foreground pt-3"><h2 className={h2}>{title}</h2>{to && <More to={to}>{all}</More>}</div>{children}</div></section>;
}
const Tiles = ({ list, four }: { list: Report[]; four?: boolean }) => <><div className={cn("hidden gap-x-7 gap-y-9 sm:grid sm:grid-cols-2", four && list.length > 3 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>{list.map((n) => <NewsTile key={n.id} item={n} />)}</div><div className="divide-y divide-foreground/10 sm:hidden">{list.map((n) => <NewsRow key={n.id} item={n} />)}</div></>;
const Rows = ({ list }: { list: Report[] }) => <div className="grid gap-x-12 md:grid-cols-2">{list.map((n) => <div key={n.id} className="border-b hx-line"><NewsRow item={n} /></div>)}</div>;
const Top = ({ list }: { list: Report[] }) => list.length < 3 ? <Tiles list={list} /> : <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[1.5fr_1fr]"><LeadStory item={list[0]} /><div className="divide-y divide-foreground/10 lg:-mt-4">{list.slice(1, 6).map((n) => <NewsRow key={n.id} item={n} />)}</div></div>;

/** Any country of the world, by region. The reader's own stands first. */
function PlacePick({ value }: { value: string }) {
  const go = useNavigate(), mine = useCountry().name, own = placeNamed(mine)?.name;
  return (
    <label className={cn("relative inline-flex h-11 w-full items-center rounded-lg font-bold sm:w-auto", value ? "bg-primary text-primary-foreground" : "bg-foreground/[0.07]")}>
      <Globe2 className="pointer-events-none absolute left-3.5 h-4 w-4" aria-hidden /><span className="sr-only">News from any country</span>
      <select value={value} onChange={(e) => go(e.target.value ? toPlace(e.target.value) : "/news")} className="h-full w-full cursor-pointer appearance-none rounded-lg bg-transparent pl-10 pr-10 text-base outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-60">
        <option value="" className="text-slate-900">{value ? "The whole world" : "Choose any country"}</option>
        {own && <optgroup label="Your country" className="text-slate-900"><option value={own}>{own}</option></optgroup>}
        {Object.entries(REGIONS).map(([id, name]) => <optgroup key={id} label={name} className="text-slate-900">{PLACES.filter((p) => p.region === id && p.name !== own).map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}</optgroup>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 h-4 w-4" aria-hidden />
    </label>
  );
}

type Who = { title: string; at: string; url: string };
/** The outbreaks WHO has reported in a country or a region. */
function useWho(place: string) {
  const [got, setGot] = useState<{ place: string; list: Who[] }>({ place: "", list: [] });
  useEffect(() => {
    let on = true;
    if (place) void outbreaksNow().then((all: { reports: Who[] }[]) => {
      const list = all.flatMap((o) => o.reports).filter((r) => isFrom({ title: r.title, info: { section: "world" } } as Report, place)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 5);
      if (on) setGot({ place, list });
    });
    return () => { on = false; };
  }, [place]);
  return got.place === place ? got.list : [];
}

/** Everything about one country or region: its own stories, what WHO reports there, then its region and the world, so that no country is ever empty. */
function PlaceNews({ place, name, own, world }: { place: string; name: string; own: Report[]; world: Report[] }) {
  const who = useWho(place), region = placeNamed(place)?.region ?? "";
  const near = region ? world.filter((n) => isFrom(n, region) && !own.includes(n)).slice(0, 6) : [], rest = world.filter((n) => !own.includes(n) && (near.length < 2 || !near.includes(n)) && ["world", "africa", "kenya"].includes(n.info.section)).slice(0, 8);
  return (
    <>
      {(own.length > 0 || who.length === 0) && <div className={cn(wrap, "pb-8")}>{own.length ? <Top list={own} /> : <p className="max-w-2xl rounded-xl bg-foreground/[0.05] px-6 py-5 text-[1.0625rem] leading-relaxed">We have no health story from {name} right now, and WHO reports no new outbreak there. Here is what matters nearby and around the world.</p>}</div>}
      {who.length > 0 && <Block title={`Outbreaks WHO reports in ${name}`} to="/outbreaks" all="All outbreaks"><ul className="divide-y divide-foreground/10">{who.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noopener noreferrer" className="group flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3.5"><span className="text-[1.0625rem] font-bold leading-snug group-hover:underline">{r.title}</span><span className="inline-flex items-center gap-2 text-[0.9375rem] text-foreground/60">WHO, {newsAge(r.at)}<ExternalLink className="h-4 w-4" aria-hidden /></span></a></li>)}</ul></Block>}
      {own.length > 6 && <Block title={`More from ${name}`}><Tiles list={own.slice(6)} /></Block>}
      {near.length > 1 && <Block title={`Across ${region === "americas" || region === "middle-east" ? "the " : ""}${REGIONS[region]}`} to={toPlace(region)}><Tiles list={near} /></Block>}
      {rest.length > 0 && <Block soft title="Around the world" to="/news" all="All health news"><Rows list={rest} /></Block>}
    </>
  );
}

/** The front page: the latest first, then a section for each thing readers come for. No story stands on it twice. */
function Front({ list: every, end }: { list: Report[]; end: boolean }) {
  const mine = placeNamed(useCountry().name)?.name ?? "", list = useMemo(() => forReader(every, mine, 12) as Report[], [every, mine]);
  const s = useMemo(() => {
    const used = new Set<Report>(), take = (test: (n: Report) => boolean, max: number, least = 1) => { const got = list.filter((n) => !used.has(n) && test(n)).slice(0, max); if (got.length < least) return []; got.forEach((n) => used.add(n)); return got; };
    const event = (n: Report) => ["kenya", "africa", "world"].includes(n.info.section);
    // the first stories come from different places, so that no single country fills the top
    const top: Report[] = [], seen = new Map<string, number>();
    const first = mine ? list.find((n) => event(n) && isFrom(n, mine)) : undefined;
    for (const n of [...(first ? [first] : []), ...list.filter((x) => event(x) && x !== first)]) { const p = n.info.section === "kenya" ? "Kenya" : ""; if (p && (seen.get(p) ?? 0) >= (p === mine ? 4 : 2)) continue; seen.set(p, (seen.get(p) ?? 0) + 1); top.push(n); if (top.length === 6) break; }
    top.forEach((n) => used.add(n));
    const home = mine ? take((n) => isFrom(n, mine), 6, 3) : [];
    const study = take((n) => event(n) && STUDY.test(n.title), 4, 3);
    const regions = Object.keys(REGIONS).map((id) => ({ id, list: take((n) => event(n) && isFrom(n, id), 4) })).filter((r) => r.list.length > 1);
    if (regions.length < 2) regions.forEach((r) => r.list.forEach((n) => used.delete(n)));
    const guides = take((n) => n.info.section === "health", 8, 2), training = take((n) => n.info.section === "training", 4, 2);
    return { top, home, study, regions, guides, training, rest: list.filter((n) => !used.has(n)) };
  }, [list, mine]);
  return (
    <>
      <div className={cn(wrap, "pb-8")}><Top list={s.top} /></div>
      <div className="hx-soft py-9 sm:py-12"><NearYou most={4} className={wrap} /><LocalAlerts className={cn(wrap, "pt-10")} /></div>
      {s.home.length > 0 && <Block title={`Health news from ${mine}`} to={toPlace(mine)}><Tiles list={s.home} /></Block>}
      {s.study.length > 0 && <Block title="New research and treatments"><Tiles list={s.study} four /></Block>}
      {s.regions.length > 1 && <Block soft title="By region"><div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">{s.regions.map((r) => <div key={r.id}><h3 className="border-b hx-line pb-2"><Link to={toPlace(r.id)} className="text-base font-bold text-primary hover:underline">{REGIONS[r.id]}</Link></h3><div className="divide-y divide-foreground/10">{r.list.map((n) => <NewsLine key={n.id} item={n} />)}</div></div>)}</div></Block>}
      {s.guides.length > 0 && <Block title="Health guides" to="/news?section=health"><Rows list={s.guides} /></Block>}
      {s.training.length > 0 && <Block title="Medical schools and careers" to="/news?section=training"><Tiles list={s.training} four /></Block>}
      {s.rest.length > 0 && <Block title="More health news"><Tiles list={s.rest} />{!end && <div className="mt-10"><Waiting /></div>}</Block>}
    </>
  );
}

/** Health news of the whole world, or of one country, region or subject. */
export default function News() {
  const [params] = useSearchParams(), section = params.get("section") || "";
  const asked = params.get("place") || params.get("region") || (section === "kenya" ? "Kenya" : section === "africa" ? "africa" : "");
  const place = asked in REGIONS ? asked : placeNamed(asked)?.name ?? "", part = section === "health" || section === "training" ? section : "", tab = part || place;
  const { list, end, failed, more } = useFeed(part, place), world = useFeed("", "").list, foot = useRef<HTMLDivElement>(null);
  const head = newsHead(part, place), bar = useRef<HTMLElement>(null);
  useEffect(() => { updateMetaTags({ title: head.title, description: head.description, url: `${SITE_URL}${head.path}`, type: "website" }); }, [head.title, head.description, head.path]);
  useEffect(() => { const on = bar.current?.querySelector<HTMLElement>("[aria-current]"); if (on && bar.current) bar.current.scrollLeft = on.offsetLeft - 60; }, [tab]);
  useEffect(() => {
    if (!foot.current || end || failed || !list) return;
    const seen = new IntersectionObserver((e) => { if (e[0].isIntersecting) more(); }, { rootMargin: "900px" });
    seen.observe(foot.current);
    return () => seen.disconnect();
  }, [end, failed, list, more]);

  return (
    <div className="site-health pb-10">
      <header className={cn(wrap, "pt-7 sm:pt-9")}>
        <p className="text-[0.9375rem] text-foreground/60">{today()}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-x-8 gap-y-4"><div><h1 className="hx text-[2rem] leading-[1.1] sm:text-[2.6rem]">{head.heading}</h1><p className="mt-2 max-w-2xl text-[1.0625rem] leading-relaxed text-foreground/75">{head.lead}</p></div><PlacePick value={place in REGIONS ? "" : place} /></div>
      </header>
      <div className={cn(wrap, "mb-7 mt-5")}><nav ref={bar} aria-label="Parts of the news" className="relative -mx-5 flex gap-7 overflow-x-auto border-b hx-line px-5 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {TABS.map(([key, label]) => <Link key={key} to={key === "" ? "/news" : key in REGIONS ? toPlace(key) : `/news?section=${key}`} aria-current={tab === key ? "page" : undefined} className={cn("-mb-px shrink-0 whitespace-nowrap border-b-[3px] py-3 text-base font-bold transition-colors", tab === key ? "border-primary text-primary" : "border-transparent text-foreground/70 hover:text-foreground")}>{label}</Link>)}
      </nav></div>
      {!list ? <div className={wrap}><Waiting /></div>
        : place ? <PlaceNews place={place} name={head.name} own={list} world={world ?? []} />
        : part ? <><div className={cn(wrap, "pb-8")}><Top list={list} /></div>{list.length > 6 && <Block title={part === "health" ? "More health guides" : "More on careers"}><Tiles list={list.slice(6)} /></Block>}</>
        : <Front list={list} end={end} />}
      {failed && <p className="py-10 text-center text-lg text-muted-foreground">The news could not be loaded. <button type="button" onClick={more} className="font-bold text-primary hover:underline">Try again</button></p>}
      <div ref={foot} aria-hidden />
    </div>
  );
}
