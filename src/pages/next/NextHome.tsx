import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, CalendarPlus, Search, X } from "lucide-react";
import { wrap } from "@/components/next/NextFrame";
import { Card, H2, Row, Sentence, Waiting, Weeks, weekOf } from "@/components/next/NextParts";
import { NewsTile } from "@/components/news/NewsCard";
import { useCountry } from "@/health/country";
import { useNews } from "@/lib/news";
import { calendarFeed, change, toggleTopic, useMe, useOpen, useWho, type Opportunity } from "@/next/data";
import { comingDays } from "@/next/days.js";
import { GROUPS } from "@/next/groups.js";
import { FIXED } from "@/next/pages.js";
import { comingBack, lastTime } from "@/next/yearly.js";
import { TOPICS, arrange, countrySlug, fits, googleCalendar, isoDay, kindOf, matches, openTo, shortDate } from "@/next/rules.js";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

const CAREER = /\b(students?|interns?|scholar|training|curricul|medical school|nurses?|doctors?|artificial intelligence|\bAI\b|research)\b/i;
const Grid = ({ list, isNew }: { list: Opportunity[]; isNew: (o: Opportunity) => boolean }) => <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{list.map((o) => <Card key={o.slug} o={o} fresh={isNew(o)} />)}</div>;

export default function NextHome() {
  const { list, failed } = useOpen(), who = useWho(), me = useMe(), country = useCountry(), { hash } = useLocation(), today = isoDay();
  const [kind, setKind] = useState(""), [topic, setTopic] = useState(""), [q, setQ] = useState(""), [free, setFree] = useState(false), [week, setWeek] = useState(""), [all, setAll] = useState(false);
  const news = useNews(60);
  useEffect(() => { updateMetaTags({ ...FIXED["/pulse"], url: `${SITE_URL}/pulse`, type: "website" }); }, []);
  useEffect(() => { if (hash === "#saved") window.setTimeout(() => document.getElementById("saved")?.scrollIntoView({ block: "start" }), 60); }, [hash, list]);
  // what a returning reader has not seen yet; the list is remembered when they leave
  const [seen] = useState(() => new Set(me.seen)), first = seen.size === 0;
  useEffect(() => { if (list?.length) change({ seen: list.map((o) => o.slug) }); }, [list]);
  const isNew = (o: Opportunity) => !first && !seen.has(o.slug) && fits(o, who).ok && (!me.topics.length || me.topics.some((t) => o.topics.includes(t)));

  const mine = useMemo(() => (list ?? []).filter((o) => fits(o, who).ok), [list, who]);
  const asked = mine.filter((o) => matches(o, { kind, topic, q, free })), shown = arrange(week ? asked.filter((o) => weekOf(o, today) === week) : asked, who, today);
  const home = shown.home as Opportunity[], away = shown.away as Opportunity[], others = (list?.length ?? 0) - mine.length, saved = (list ?? []).filter((o) => me.saved.includes(o.slug));
  const filtered = Boolean(kind || topic || q || free || week), clear = () => { setKind(""); setTopic(""); setQ(""); setFree(false); setWeek(""); };
  const fresh = (list ?? []).filter(isNew), days = comingDays(today, 5), groups = [...GROUPS.filter((g) => g.country === country.id), ...GROUPS.filter((g) => !g.country)].slice(0, 4), stories = (news ?? []).filter((n) => CAREER.test(n.title)).slice(0, 3);
  const yearly = useMemo(() => (list ? comingBack(openTo, country.id, today, list) : []).filter((y) => !me.course || y.kind !== "course").slice(0, 8), [list, country.id, today, me.course]);
  const chip = (on: boolean) => cn("h-10 shrink-0 whitespace-nowrap rounded-full px-4 text-[0.9375rem] font-semibold transition-colors", on ? "bg-foreground text-background" : "bg-foreground/[0.06] hover:bg-foreground/[0.12]");

  return (
    <div>
      <section className={cn(wrap, "pb-9 pt-9 sm:pb-12 sm:pt-14")}>
        <h1 className="hx max-w-4xl text-[2.4rem] leading-[1.05] sm:text-[4rem]">Find what is open to you, before it closes.</h1>
        <Sentence kind={kind} setKind={setKind} className="mt-7 max-w-4xl text-[1.25rem] sm:mt-9 sm:text-[1.75rem]" />
      </section>

      <section aria-label="Dates by week" className="bg-[hsl(var(--ink))] text-white"><div className={cn(wrap, "py-7 sm:py-9")}>
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1"><h2 className="hx text-[1.35rem]">{list ? `${mine.length} open to you now` : "Looking up what is open"}</h2><p className="text-base text-white/70">Deadlines and dates, week by week. Tap a week.</p></div>
        <Weeks list={asked} picked={week} pick={setWeek} />
      </div></section>

      <section className={cn(wrap, "pt-8 sm:pt-10")} aria-label="Everything open">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <label className="relative block lg:w-80"><span className="sr-only">Search</span><Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/50" aria-hidden /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a name, city or subject" className="h-12 w-full rounded-full border hx-line bg-background pl-12 pr-4 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" /></label>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:flex-1 lg:px-0"><button type="button" aria-pressed={free} onClick={() => setFree((v) => !v)} className={chip(free)}>Free</button>{TOPICS.map((t) => <button key={t.id} type="button" aria-pressed={topic === t.id} onClick={() => setTopic(topic === t.id ? "" : t.id)} className={chip(topic === t.id)}>{t.name}</button>)}</div>
        </div>
        {filtered && <button type="button" onClick={clear} className="mt-4 inline-flex items-center gap-1.5 text-base font-bold text-primary"><X className="h-4 w-4" aria-hidden />Clear {week ? `the week of ${shortDate(week)}` : "the filters"}</button>}

        {!list && <div className="mt-9"><Waiting /></div>}
        {failed && <p role="status" className="mt-9 text-[1.0625rem]">The list could not be loaded. Check your connection and open the page again.</p>}
        {fresh.length > 0 && !filtered && <div className="mt-9 rounded-2xl hx-soft px-6 py-5"><h2 className="hx text-[1.25rem]">{fresh.length} new for you since your last visit</h2><div className="grid gap-x-10 md:grid-cols-2">{fresh.slice(0, 4).map((o) => <Row key={o.slug} o={o} />)}</div></div>}
        {home.length > 0 && <div className="mt-9"><div className="mb-6 flex flex-wrap items-end justify-between gap-3"><h2 className={H2}>In {country.name}</h2><Link to={`/opportunities/${countrySlug(country.id)}`} className="inline-flex items-center gap-1.5 text-base font-bold text-primary">Everything for {country.name}<ArrowRight className="h-4 w-4" aria-hidden /></Link></div><Grid list={all || filtered ? home : home.slice(0, 6)} isNew={isNew} /></div>}
        {away.length > 0 && <div className="mt-14"><h2 className={cn(H2, "mb-6")}>{country.id ? `Abroad and online, open to ${country.name}` : "Open around the world"}</h2><Grid list={all || filtered ? away : away.slice(0, 9)} isNew={isNew} /></div>}
        {list && !failed && !home.length && !away.length && <div className="mt-10 max-w-xl"><h2 className={H2}>Nothing open fits this</h2><p className="mt-2 text-[1.0625rem] leading-relaxed text-foreground/75">Take away a filter, or choose "any level" in the sentence above. New ones are added every day.</p></div>}
        {!all && !filtered && (home.length > 6 || away.length > 9) && <button type="button" onClick={() => setAll(true)} className="mt-10 inline-flex h-12 items-center rounded-full bg-foreground px-7 text-base font-bold text-background">Show all {mine.length}</button>}
        {others > 0 && list && !failed && <p className="mt-8 text-base text-foreground/70">{others} more {others === 1 ? "is" : "are"} open to other levels, courses or countries. Change the sentence at the top to see {others === 1 ? "it" : "them"}.</p>}
      </section>

      {yearly.length > 2 && !filtered && <section className={cn(wrap, "pt-16 sm:pt-20")} aria-labelledby="yearly">
        <h2 id="yearly" className={H2}>Not open yet, but they come every year</h2>
        <p className="mt-2 max-w-2xl text-[1.0625rem] leading-relaxed text-foreground/75">Get your papers ready early. The month is when it opened last time. The organiser sets the new date.</p>
        <ol className="mt-6 grid gap-x-12 border-t hx-line lg:grid-cols-2">{yearly.map((y) => (
          <li key={y.id} className="flex gap-5 border-b hx-line py-5">
            <span className="w-14 shrink-0"><span className="hx block text-[1.35rem] leading-none text-primary">{new Date(`${y.next}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}</span><span className="mt-1 block text-[0.875rem] text-foreground/60">{y.next.slice(0, 4)}</span></span>
            <span className="min-w-0 flex-1">
              <a href={y.url} target="_blank" rel="noopener noreferrer" className="hx text-[1.125rem] leading-snug hover:underline underline-offset-4">{y.name}</a>
              <span className="mt-1 block text-base leading-relaxed text-foreground/75">{y.who}</span>
              <span className="mt-1 block text-[0.9375rem] text-foreground/60">{kindOf(y.kind).one}. {lastTime(y)}</span>
              <a href={googleCalendar({ title: `Check if ${y.name} is open`, from: y.next, to: y.next, text: `${lastTime(y)} Official page: ${y.url}`, url: y.url, place: "" })} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-[2.75rem] items-center gap-1.5 text-[0.9375rem] font-bold text-primary"><CalendarPlus className="h-4 w-4" aria-hidden />Remind me</a>
            </span>
          </li>))}</ol>
      </section>}

      <section id="saved" className={cn(wrap, "scroll-mt-20 pt-16 sm:pt-20")}>
        <div className="grid gap-x-14 gap-y-8 rounded-[1.75rem] hx-soft px-6 py-8 sm:px-10 sm:py-10 lg:grid-cols-2">
          <div>
            <h2 className={H2}>{saved.length ? "Saved by you" : "Never miss a date"}</h2>
            {saved.length ? <div className="mt-3 divide-y divide-foreground/10">{saved.map((o) => <Row key={o.slug} o={o} />)}</div> : <p className="mt-2 max-w-md text-[1.0625rem] leading-relaxed text-foreground/75">Tap the bookmark on anything you like and it stays here. Your phone's calendar can remind you two days before each date.</p>}
          </div>
          <div>
            <h3 className="hx text-[1.2rem]">What do you care about?</h3>
            <div className="mt-3.5 flex flex-wrap gap-2">{TOPICS.map((t) => { const on = me.topics.includes(t.id); return <button key={t.id} type="button" aria-pressed={on} onClick={() => toggleTopic(t.id)} className={cn("h-10 rounded-full px-4 text-[0.9375rem] font-semibold transition-colors", on ? "bg-primary text-primary-foreground" : "bg-background hover:bg-foreground/[0.06]")}>{t.name}</button>; })}</div>
            <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${calendarFeed({ who, topics: me.topics })}`)}`} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-foreground px-6 text-base font-bold text-background"><CalendarPlus className="h-5 w-5" aria-hidden />Put it all in Google Calendar</a>
            <p className="mt-3 text-[0.9375rem] leading-relaxed text-foreground/70">The calendar follows your choices and adds new dates by itself. <a href={`webcal://${calendarFeed({ who, topics: me.topics })}`} className="font-bold text-primary underline underline-offset-4">iPhone or Outlook</a></p>
          </div>
        </div>
      </section>

      <section className={cn(wrap, "grid gap-x-14 gap-y-14 pt-16 sm:pt-20 lg:grid-cols-2")}>
        <div><div className="flex items-end justify-between gap-4"><h2 className={H2}>World health days</h2><Link to="/health-days" className="text-base font-bold text-primary">All of them</Link></div>
          <ol className="mt-4 divide-y divide-foreground/10">{days.map((d) => <li key={d.id}><Link to={`/health-days#${d.id}`} className="group flex gap-5 py-4"><span className="hx w-[4.5rem] shrink-0 text-[1.0625rem] text-[#b45309] dark:text-[hsl(var(--highlight))]">{shortDate(d.on)}</span><span><span className="hx block text-[1.0625rem] leading-snug group-hover:underline underline-offset-4">{d.name}</span><span className="mt-0.5 block text-base text-foreground/70">{d.about}</span></span></Link></li>)}</ol></div>
        <div><div className="flex items-end justify-between gap-4"><h2 className={H2}>Groups to join</h2><Link to="/health-groups" className="text-base font-bold text-primary">All of them</Link></div>
          <ul className="mt-4 divide-y divide-foreground/10">{groups.map((g) => <li key={g.name}><a href={g.url} target="_blank" rel="noopener noreferrer" className="group block py-4"><span className="hx block text-[1.0625rem] leading-snug group-hover:underline underline-offset-4">{g.name}</span><span className="mt-0.5 block text-base text-foreground/70">{g.who}. {g.cost}.</span></a></li>)}</ul></div>
      </section>

      {stories.length === 3 && <section className={cn(wrap, "pt-16 sm:pt-20")}><div className="mb-6 flex items-end justify-between gap-4"><h2 className={H2}>In the news</h2><Link to="/news" className="text-base font-bold text-primary">All news</Link></div><div className="grid gap-6 md:grid-cols-3">{stories.map((n) => <NewsTile key={n.id} item={n} />)}</div></section>}

      <section className={cn(wrap, "py-16 sm:py-20")}><div className="flex flex-wrap items-center justify-between gap-x-12 gap-y-6 border-t hx-line pt-10"><div className="max-w-2xl"><h2 className={H2}>Seen a poster in a WhatsApp group?</h2><p className="mt-2 text-[1.0625rem] leading-relaxed text-foreground/75">Paste the message or the link. When it has been checked, every student can see it.</p></div><Link to="/add-opportunity" className="inline-flex h-12 items-center rounded-full bg-[hsl(var(--highlight))] px-7 text-base font-bold text-slate-900 hover:brightness-105">Add an opportunity</Link></div></section>
    </div>
  );
}
