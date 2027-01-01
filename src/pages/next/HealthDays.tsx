import { useEffect, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight, CalendarPlus } from "lucide-react";
import { wrap } from "@/components/next/NextFrame";
import { H2, Row } from "@/components/next/NextParts";
import { downloadIcs } from "@/lib/reminders";
import { useOpen } from "@/next/data";
import { comingDays } from "@/next/days.js";
import { FIXED, siteAddress } from "@/next/pages.js";
import { calendarFile, daysTo, googleCalendar, isoDay, longDate, shortDate } from "@/next/rules.js";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

type Day = ReturnType<typeof comingDays>[number];
const entry = (d: Day) => ({ id: `day-${d.id}-${d.on.slice(0, 4)}`, title: d.name, from: d.on, to: d.on, place: "", text: `${d.about}\n${siteAddress("/health-days")}` });
const away = (n: number) => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 60 ? `In ${n} days` : `In ${Math.round(n / 30)} months`);

/** The world health days, from the next one on, month by month. */
export default function HealthDays() {
  const today = isoDay(), days = useMemo(() => comingDays(today), [today]), { list } = useOpen(), { hash } = useLocation(), [next, ...rest] = days;
  useEffect(() => { updateMetaTags({ ...FIXED["/health-days"], url: `${SITE_URL}/health-days`, type: "website" }); }, []);
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "center" }); }, [hash]);
  const months = [...new Set(rest.map((d) => d.on.slice(0, 7) as string))] as string[], tie = (list ?? []).filter((o) => o.topics.includes(next.topic)).slice(0, 3);
  const button = "inline-flex h-11 items-center gap-2 rounded-full px-5 text-base font-bold";
  return (
    <div className="pb-20">
      <section className="bg-[hsl(var(--ink))] text-white"><div className={cn(wrap, "grid gap-10 py-11 sm:py-16 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-end")}>
        <div id={next.id} className="scroll-mt-24"><h1 className="text-[1.125rem] font-semibold text-white/80">World health days</h1><p className="hx mt-3 text-[2.2rem] leading-[1.06] sm:text-[3.6rem]">{next.name}</p><p className="mt-4 text-[1.25rem] font-bold text-[hsl(var(--highlight))]">{longDate(next.on)}. {away(daysTo(next.on, today))}</p><p className="mt-2 max-w-xl text-[1.125rem] leading-relaxed text-white/80">{next.about}</p>
          <div className="mt-7 flex flex-wrap gap-3"><a href={next.url} target="_blank" rel="noopener noreferrer" className={cn(button, "bg-[hsl(var(--highlight))] text-slate-900")}>Join in<ArrowUpRight className="h-4 w-4" aria-hidden /></a><a href={googleCalendar(entry(next))} target="_blank" rel="noopener noreferrer" className={cn(button, "bg-white/15 hover:bg-white/25")}><CalendarPlus className="h-4 w-4" aria-hidden />Google Calendar</a></div></div>
        <div className="lg:justify-self-end"><p className="max-w-sm text-[1.0625rem] leading-relaxed text-white/80">Planning an outreach, a talk or a post? Put the whole year in your phone, so that you start in time.</p><button type="button" onClick={() => downloadIcs("world-health-days", calendarFile(days.map(entry), "World health days"))} className={cn(button, "mt-4 bg-white text-slate-900")}>Download all {days.length} days</button></div>
      </div></section>
      <div className={cn(wrap, "grid gap-x-14 pt-12 lg:grid-cols-[minmax(0,1fr)_19rem]")}>
        <div>{months.map((m) => <section key={m} className="mb-10 grid gap-x-8 sm:grid-cols-[8.5rem_minmax(0,1fr)]"><h2 className="hx text-[1.35rem] leading-tight sm:sticky sm:top-24 sm:self-start sm:pt-4">{longDate(`${m}-01`).replace(/^1 /, "")}</h2><ol className="divide-y divide-foreground/10 border-t hx-line">{rest.filter((d) => d.on.startsWith(m)).map((d) => (
          <li key={d.id} id={d.id} className="scroll-mt-24 py-4"><div className="flex gap-5"><span className="hx w-16 shrink-0 whitespace-nowrap text-[1.0625rem] text-[#b45309] dark:text-[hsl(var(--highlight))]">{shortDate(d.on)}</span><div className="min-w-0"><h3 className="hx text-[1.125rem] leading-snug">{d.name}</h3><p className="mt-1 text-base leading-relaxed text-foreground/75">{d.about}</p><p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.9375rem] font-bold text-primary"><a href={d.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{d.by}</a>{d.study && <Link to={`/topic/${d.study}`} className="hover:underline">Study the topic</Link>}<a href={googleCalendar(entry(d))} target="_blank" rel="noopener noreferrer" className="hover:underline">Add to calendar</a></p></div></div></li>))}</ol></section>)}</div>
        {tie.length > 0 && <aside className="lg:sticky lg:top-24 lg:self-start"><h2 className={cn(H2, "!text-[1.25rem]")}>Open now on the same subject</h2><div className="mt-2 divide-y divide-foreground/10">{tie.map((o) => <Row key={o.slug} o={o} />)}</div></aside>}
      </div>
    </div>
  );
}
