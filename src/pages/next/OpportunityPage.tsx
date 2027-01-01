import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowUpRight, Bell, CalendarPlus, Check, Download, X } from "lucide-react";
import { wrap } from "@/components/next/NextFrame";
import { Card, H2, Photo, Row, SaveButton, StagePicker, Waiting, captionOf, placeOf } from "@/components/next/NextParts";
import ShareButton from "@/components/ShareButton";
import { ContactButtons } from "@/components/health/ContactBox";
import { useNews } from "@/lib/news";
import { NewsTile } from "@/components/news/NewsCard";
import { addReminder, downloadIcs } from "@/lib/reminders";
import { useCountry } from "@/health/country";
import { useMe, useOne, useOpen, useWho, type Opportunity } from "@/next/data";
import { cardOf, listMeta, metaOf, siteAddress } from "@/next/pages.js";
import { COURSES, KINDS, TOPICS, arrange, calendarEntries, calendarFile, coursesText, dateRange, daysTo, fits, googleCalendar, inList, isOpen, isoDay, kindOf, leftLabel, levelsText, listAt, longDate, nextStep, openToText, pathOf, topicName } from "@/next/rules.js";
import MySaved from "@/pages/next/MySaved";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

type List = { slug: string; title: string; lead: string; short: string; who?: Record<string, string>; filter?: Record<string, string> };
const noindex = (on: boolean) => { let m = document.querySelector<HTMLMetaElement>('meta[name="robots"][data-next]'); if (on && !m) { m = document.createElement("meta"); m.name = "robots"; m.content = "noindex"; m.dataset.next = "1"; document.head.append(m); } if (!on) m?.remove(); };

function ListPage({ l }: { l: List }) {
  const { list } = useOpen(), me = useWho(), country = useCountry(), who = { ...me, ...(l.who ?? {}) };
  useEffect(() => { updateMetaTags({ ...listMeta(l), url: `${SITE_URL}/opportunities/${l.slug}`, type: "website" }); }, [l]);
  const fitting = (list ?? []).filter((o) => inList(o, l)), { home, away } = arrange(fitting, { country: who.country }) as { home: Opportunity[]; away: Opportunity[] }, place = l.who?.country ? l.short : country.name;
  const pill = "inline-flex h-10 items-center rounded-full bg-foreground/[0.06] px-4 text-[0.9375rem] font-semibold hover:bg-foreground/[0.12]";
  return (
    <div className={cn(wrap, "pb-20 pt-9 sm:pt-14")}>
      <h1 className="hx max-w-4xl text-[2.1rem] leading-[1.08] sm:text-[3.25rem]">{l.title}</h1>
      <p className="mt-4 max-w-2xl text-[1.125rem] leading-relaxed text-foreground/75">{l.lead}</p>
      {!list && <div className="mt-10"><Waiting /></div>}
      {home.length > 0 && <><h2 className={cn(H2, "mb-6 mt-11")}>In {place}</h2><div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{home.map((o) => <Card key={o.slug} o={o} />)}</div></>}
      {away.length > 0 && <><h2 className={cn(H2, "mb-6 mt-14")}>{home.length || place ? "Abroad and online" : "Open now"}</h2><div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{away.map((o) => <Card key={o.slug} o={o} />)}</div></>}
      {list && !fitting.length && <p className="mt-10 max-w-xl text-[1.0625rem] leading-relaxed">Nothing is open here today. <Link to="/pulse" className="font-bold text-primary underline underline-offset-4">See everything that is open</Link></p>}
      <nav aria-label="Other lists" className="mt-16 space-y-6 border-t hx-line pt-9">
        {([["By kind", KINDS.map((k) => [k.slug, k.many])], ["By course", COURSES.map((c) => [`for-${c.id}`, c.name])], ["By subject", TOPICS.map((t) => [`in-${t.id}`, t.name])]] as [string, string[][]][]).map(([h, items]) => <div key={h}><h2 className="hx text-[1.15rem]">{h}</h2><ul className="mt-3 flex flex-wrap gap-2">{items.map(([slug, name]) => <li key={slug}><Link to={`/opportunities/${slug}`} aria-current={slug === l.slug ? "page" : undefined} className={cn(pill, slug === l.slug && "bg-foreground text-background hover:bg-foreground")}>{name}</Link></li>)}</ul></div>)}
      </nav>
    </div>
  );
}

function Remind({ o }: { o: Opportunity }) {
  const [open, setOpen] = useState(false), [done, setDone] = useState(""), today = isoDay(), step = nextStep(o, today); if (!step) return null;
  const left = daysTo(step.date, today), choices = [[7, "One week before"], [2, "Two days before"], [1, "The day before"]].filter(([n]) => left > (n as number)) as [number, string][];
  const set = (n: number, name: string) => { const d = new Date(`${step.date}T08:00:00`); d.setDate(d.getDate() - n); addReminder(`${step.label} ${longDate(step.date)}: ${o.title}`, d.getTime()); try { if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission(); } catch { /* not offered here */ } setDone(name); setOpen(false); };
  if (!choices.length) return null;
  return <div><button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-foreground/[0.07] px-5 font-bold hover:bg-foreground/[0.12]">{done ? <Check className="h-5 w-5" aria-hidden /> : <Bell className="h-5 w-5" aria-hidden />}{done ? "Reminder is set" : "Remind me"}</button>
    {open && <div className="mt-2 grid gap-1 rounded-2xl border hx-line p-2">{choices.map(([n, name]) => <button key={n} type="button" onClick={() => set(n, name)} className="rounded-xl px-3 py-2.5 text-left text-base font-semibold hover:bg-foreground/[0.06]">{name}, at 8 am</button>)}<p className="px-3 pb-1.5 pt-1 text-[0.875rem] leading-snug text-foreground/65">It shows when OmpathPulse is open. Your calendar can remind you when it is not.</p></div>}
  </div>;
}

function OnePage({ o }: { o: Opportunity }) {
  const today = isoDay(), who = useWho(), mine = useMe().saved.includes(o.slug), { list } = useOpen(), news = useNews(200), open = isOpen(o, today), step = nextStep(o, today), verdict = fits(o, who), kind = kindOf(o.kind), d = o.details ?? {}, url = siteAddress(pathOf(o)), entries = calendarEntries(o, today);
  useEffect(() => { updateMetaTags({ ...metaOf(o, today), url: `${SITE_URL}${pathOf(o)}`, image: cardOf(o), type: "article" }); noindex(!open); return () => noindex(false); }, [o, today, open]);
  const alike = (arrange((list ?? []).filter((x) => x.slug !== o.slug && fits(x, who).ok && (x.kind === o.kind || x.topics.some((t) => o.topics.includes(t)))), {}, today).away as Opportunity[]).slice(0, 3);
  const words = o.topics.map((t) => topicName(t).split(" ")[0].toLowerCase()).filter((w) => w.length > 5), stories = (news ?? []).filter((n) => words.some((w) => n.title.toLowerCase().includes(w))).slice(0, 3);
  const times = [...(o.opens_on ? [{ label: "Opens", date: o.opens_on }] : []), ...o.dates, ...(o.closes_on && !o.dates.some((x) => x.date === o.closes_on) ? [{ label: o.starts_on ? "Registration closes" : "Applications close", date: o.closes_on }] : []), ...(o.starts_on ? [{ label: o.ends_on && o.ends_on !== o.starts_on ? "First day" : "The day", date: o.starts_on }] : []), ...(o.ends_on && o.ends_on !== o.starts_on ? [{ label: "Last day", date: o.ends_on }] : [])].sort((a, b) => a.date.localeCompare(b.date));
  const known = Boolean(who.country || who.level || who.course), applyWords = step && /abstract/i.test(step.label) ? "Open" : o.kind === "job" || !o.starts_on ? "Apply" : "Register";
  const apply = open && <a href={o.apply_url} target="_blank" rel="noopener noreferrer" className="inline-flex h-[3.25rem] w-full items-center justify-center gap-2 rounded-full bg-[hsl(var(--highlight))] px-6 text-[1.0625rem] font-bold text-slate-900 hover:brightness-105">{applyWords === "Open" ? "Open their page" : `${applyWords} on their page`}<ArrowUpRight className="h-5 w-5" aria-hidden /></a>;
  const facts = [["Who", levelsText(o)], ["Course", coursesText(o)], ["From", openToText(o)], ["When", o.starts_on ? dateRange(o.starts_on, o.ends_on) : ""], ["Where", placeOf(o) + (o.online && !/online/i.test(o.place) ? ", or online" : "")], ["Cost", o.cost || "Not stated, see their page"], ["By", o.organiser]].filter(([, v]) => v);
  return (
    <article className={cn(wrap, "pb-28 pt-6 sm:pt-9 lg:pb-20")}>
      <nav aria-label="You are here" className="flex flex-wrap gap-x-2 text-[0.9375rem] text-foreground/65"><Link to="/pulse" className="font-semibold hover:text-primary hover:underline">OmpathPulse</Link><span aria-hidden>/</span><Link to={`/opportunities/${kind.slug}`} className="font-semibold hover:text-primary hover:underline">{kind.many}</Link></nav>
      <h1 className="hx mt-4 max-w-4xl text-[2rem] leading-[1.1] sm:text-[3.1rem]">{o.title}</h1>
      <p className="mt-4 max-w-3xl text-[1.125rem] leading-relaxed text-foreground/80 sm:text-[1.25rem]">{o.summary}</p>
      <div className="mt-8 grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_21.5rem]">
        <div className="min-w-0">
          {o.image && <figure><Photo o={o} width={960} className="aspect-[16/9] w-full rounded-[1.75rem]" /><figcaption className="mt-2 text-[0.8125rem] text-foreground/55">{captionOf(o) && `${captionOf(o)}. `}{o.image.credit && <>Photo: <a href={o.image.page} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{o.image.credit}</a></>}</figcaption></figure>}
          <dl className="mt-8 grid gap-x-10 sm:grid-cols-2">{facts.map(([k, v]) => <div key={k} className="flex gap-4 border-b hx-line py-3.5"><dt className="w-16 shrink-0 text-base text-foreground/60">{k}</dt><dd className="text-[1.0625rem] font-semibold leading-snug">{v}</dd></div>)}</dl>
          <div className="mt-10 space-y-4 text-[1.0938rem] leading-[1.75]">{(d.about ?? []).map((p) => <p key={p}>{p}</p>)}</div>
          {(d.get?.length ?? 0) > 0 && <section className="mt-10"><h2 className={H2}>What you get</h2><ul className="mt-4 space-y-2.5">{d.get!.map((x) => <li key={x} className="flex gap-3 text-[1.0938rem] leading-relaxed"><Check className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />{x}</li>)}</ul></section>}
          {(d.steps?.length ?? 0) > 0 && open && <section className="mt-10"><h2 className={H2}>How to {o.starts_on ? "take part" : "apply"}</h2><ol className="mt-4 space-y-4">{d.steps!.map((x, i) => <li key={x} className="flex gap-4 text-[1.0938rem] leading-relaxed"><span className="hx w-6 shrink-0 text-[1.25rem] leading-[1.4] text-[#b45309] dark:text-[hsl(var(--highlight))]">{i + 1}</span>{x}</li>)}</ol></section>}
          {o.topics.length > 0 && <ul className="mt-10 flex flex-wrap gap-2">{o.topics.map((t) => <li key={t}><Link to={`/opportunities/in-${t}`} className="inline-flex h-10 items-center rounded-full bg-foreground/[0.06] px-4 text-[0.9375rem] font-semibold hover:bg-foreground/[0.12]">{topicName(t)}</Link></li>)}</ul>}
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start max-lg:order-first">
          <div className="rounded-[1.75rem] border hx-line p-6">
            {open ? step && <><p className="text-base font-semibold text-foreground/70">{step.label}</p><p className="hx mt-0.5 text-[1.9rem] leading-tight">{longDate(step.date)}</p><p className="mt-1 text-base font-bold text-[#b45309] dark:text-[hsl(var(--highlight))]">{leftLabel(daysTo(step.date, today))}{o.closes_time && step.date === o.closes_on ? `, ${o.closes_time}` : ""}</p></> : <><p className="hx text-[1.5rem] leading-tight">This one has closed</p><p className="mt-2 text-base leading-relaxed text-foreground/75">Many come back every year. Below are others that are open now.</p></>}
            {open && known && <p className={cn("mt-4 flex gap-2.5 rounded-xl px-4 py-3 text-base font-semibold leading-snug", verdict.ok ? "bg-primary/10" : "bg-foreground/[0.06]")}>{verdict.ok ? <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden /> : <X className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />}{verdict.ok ? "It is open to you" : verdict.no.join(". ")}</p>}
            {open && <div className="mt-5 grid gap-2.5">{apply}
              {entries[0] && <a href={googleCalendar(entries[0])} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-foreground/[0.07] px-5 font-bold hover:bg-foreground/[0.12]"><CalendarPlus className="h-5 w-5" aria-hidden />Google Calendar</a>}
              <div className="grid grid-cols-2 gap-2.5"><button type="button" onClick={() => downloadIcs(o.slug, calendarFile(entries))} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-foreground/[0.07] px-4 font-bold hover:bg-foreground/[0.12]"><Download className="h-5 w-5" aria-hidden />iPhone</button><SaveButton slug={o.slug} title={o.title} words /></div>
              <Remind o={o} /></div>}
            {mine && <div className="mt-5 border-t hx-line pt-4"><p className="flex items-baseline justify-between gap-3 text-base font-semibold">Your application<Link to="/opportunities/mine" className="text-[0.9375rem] font-bold text-primary hover:underline">See all</Link></p><StagePicker slug={o.slug} title={o.title} className="mt-2 w-full" /></div>}
            <div className="mt-2.5 [&>div]:block"><ShareButton url={url} title={o.title} text={`${o.title}. ${step ? `${step.label} ${longDate(step.date)}.` : ""}`} className="h-11 w-full justify-center !text-base" /></div>
          </div>
          {times.length > 0 && <section className="mt-7 px-1"><h2 className="hx text-[1.2rem]">Dates</h2><ol className="mt-4 border-l-2 border-foreground/15">{times.map((t) => { const past = t.date < today, now = step?.date === t.date; return <li key={t.label + t.date} className={cn("relative pb-5 pl-6 last:pb-0", past && "text-foreground/50")}><span aria-hidden className={cn("absolute -left-[7px] top-1.5 h-3 w-3 rounded-full", now ? "bg-[hsl(var(--highlight))]" : past ? "bg-foreground/25" : "bg-foreground")} /><span className="block text-base font-bold">{longDate(t.date)}</span><span className="block text-base">{t.label}{past && ", passed"}</span></li>; })}</ol></section>}
        </aside>
      </div>
      {alike.length > 0 && <section className="mt-16"><h2 className={cn(H2, "mb-6")}>Also open to you</h2><div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{alike.map((x) => <Card key={x.slug} o={x} />)}</div></section>}
      {stories.length === 3 && <section className="mt-16"><h2 className={cn(H2, "mb-6")}>In the news</h2><div className="grid gap-6 md:grid-cols-3">{stories.map((n) => <NewsTile key={n.id} item={n} />)}</div></section>}
      <section className="mt-16 flex flex-wrap items-center justify-between gap-x-12 gap-y-5 border-t hx-line pt-9"><div className="max-w-xl"><h2 className="hx text-[1.35rem]">Need help with an application?</h2><p className="mt-1.5 text-base leading-relaxed text-foreground/75">Our student consultant can look at your abstract, letter or CV with you. Tell us too if a date here is wrong.</p></div><ContactButtons text={`Hello, I was reading about "${o.title}" on OmpathPulse and I have a question.`} /></section>
      {open && step && <div className="fixed inset-x-0 bottom-0 z-30 border-t hx-line bg-background px-5 py-3 lg:hidden"><div className="flex items-center gap-4"><p className="min-w-0 flex-1 text-[0.9375rem] leading-tight"><span className="block text-foreground/65">{step.label}</span><b>{longDate(step.date)}</b></p><a href={o.apply_url} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center gap-2 rounded-full bg-[hsl(var(--highlight))] px-7 font-bold text-slate-900">{applyWords}<ArrowUpRight className="h-5 w-5" aria-hidden /></a></div></div>}
    </article>
  );
}

function Fetch({ slug }: { slug: string }) {
  const one = useOne(slug), { list } = useOpen(), who = useWho();
  if (one === undefined) return <div aria-hidden className={cn(wrap, "animate-pulse pb-20 pt-14 motion-reduce:animate-none")}><div className="h-12 w-3/4 rounded-xl bg-foreground/[0.07]" /><div className="mt-5 h-6 w-1/2 rounded bg-foreground/[0.07]" /><div className="mt-9 aspect-[16/9] max-w-3xl rounded-[1.75rem] bg-foreground/[0.07]" /></div>;
  if (one) return <OnePage o={one} />;
  return <div className={cn(wrap, "pb-20 pt-14")}><h1 className="hx text-[2.1rem] leading-tight sm:text-[3rem]">This one is no longer listed</h1><p className="mt-3 text-[1.0625rem]">Here is what closes next.</p><div className="mt-6 grid gap-x-12 md:grid-cols-2">{(Object.values(arrange((list ?? []).filter((o) => fits(o, who).ok), who)).flat() as Opportunity[]).slice(0, 8).map((o) => <Row key={o.slug} o={o} />)}</div></div>;
}
/** /opportunities/<address>: a list (scholarships, for-nursing, kenya) or one opportunity. */
export default function OpportunityPage() {
  const { slug = "" } = useParams(), l = listAt(slug) as List | null;
  if (slug === "mine") return <MySaved />;
  return l ? <ListPage key={slug} l={l} /> : <Fetch key={slug} slug={slug} />;
}
