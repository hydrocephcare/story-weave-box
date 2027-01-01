import { useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Activity, Baby, Brain, Calculator, FlaskConical, HeartPulse, MapPin, MessageCircleQuestion, Phone, Pill, ScanText, Siren, Stethoscope } from "lucide-react";
import AskBox from "@/components/health/AskBox";
import ContactBox from "@/components/health/ContactBox";
import { CountryPick, More, Part, wrap } from "@/components/health/HealthShell";
import { useNearby } from "@/components/health/NearYou";
import { NewsPicture, NewsRow, NewsTile } from "@/components/news/NewsCard";
import { useCountry } from "@/health/country";
import { TOGETHER_LIST } from "@/health/signPages.js";
import { HEALTH_PAGES } from "@/health/pages.js";
import { whereTo } from "@/lib/healthFind";
import { forReader } from "@/lib/forReader.js";
import { QUESTIONS_CATEGORY, isFrom, labelOf, newsAge, newsPath, useNews, type News } from "@/lib/news";
import { PAGE_META } from "@/lib/pageMeta";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

const TOOLS = [["/conditions", Stethoscope], ["/lab-results", FlaskConical], ["/health-calculators", Calculator], ["/vaccines", Baby], ["/wellbeing", Brain], ["/outbreaks", Activity], ["/get-help", Phone], ["/visit-plan", HeartPulse]] as const;
const TRY = ["Yellow tongue, high fever, painful gums", "Ibuprofen", "Low haemoglobin", "Rash on both cheeks"];

const tile = "rounded-3xl";
/** What is spreading, seen from the reader's country. */
function AlertsTile({ className }: { className?: string }) {
  const c = useCountry(), near = useNearby(), first = near?.[0];
  return (
    <section aria-label="Outbreaks near you" className={cn(tile, "flex flex-col bg-foreground/[0.05] px-6 py-6", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="flex items-center gap-1.5 text-[0.9375rem] font-bold"><MapPin className="h-4 w-4" aria-hidden />Outbreaks near you</p><CountryPick label="Your country" /></div>
      {first ? <><Link to={`/outbreaks#${first.id}`} className="group mt-5 block"><h2 className="hx text-[1.5rem] leading-tight group-hover:underline">{first.ring === 0 ? `${first.name[0]}: the latest for ${c.name}` : `${first.name[0]}${first.where.length ? `: ${first.where.slice(0, 2).join(", ")}` : ""}`}</h2>{first.known && <p className="mt-1.5 max-w-xl text-[0.9375rem] leading-snug opacity-85">{first.known.safe[0]}</p>}</Link>
        <ul className="mt-5 divide-y divide-current/15 border-t border-current/15">{near!.slice(1, 4).map((o) => <li key={o.id}><Link to={`/outbreaks#${o.id}`} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-[0.9375rem] hover:underline"><span className="font-bold">{o.name[0]}</span><span className="opacity-80">{o.where.slice(0, 2).join(", ") || newsAge(o.at)}</span></Link></li>)}</ul></>
        : <Link to="/outbreaks" className="mt-5 block"><h2 className="hx text-[1.5rem] leading-tight">What is spreading now</h2><p className="mt-1.5 text-[0.9375rem]">Where it is, the signs, and how to stay safe.</p></Link>}
    </section>
  );
}

/** The front of the health site: one box that takes anything, and around it the things people come to do. */
export default function HealthHub() {
  const answers = useNews(400, QUESTIONS_CATEGORY), news = useNews(60), go = useNavigate(), c = useCountry();
  useEffect(() => { const m = PAGE_META["/health"]; updateMetaTags({ title: m.title, description: m.description, url: `${SITE_URL}/health`, type: "website" }); }, []);
  const ask = (t: string) => { const w = whereTo(t, answers ?? []); go(w.to, { state: w.state }); };
  // the reader's own country first, then the rest of the world; guides are not news
  const list = useMemo(() => { const all = forReader((news ?? []).filter((n) => ["kenya", "africa", "world"].includes(n.info.section)), c.name) as News[], own = c.name ? all.filter((n) => isFrom(n, c.name)).slice(0, 2) : []; return [...own, ...all.filter((n) => !own.includes(n))]; }, [news, c.name]), [lead, ...rest] = list;
  return (
    <div className="site-health">
      <div className={cn(wrap, "grid grid-cols-2 gap-3 pt-3 sm:gap-4 sm:pt-6 lg:grid-cols-12")}>
        <header className={cn(tile, "col-span-2 flex flex-col site-ink justify-between gap-7 px-6 py-8 sm:px-9 sm:py-10 lg:col-span-8 lg:min-h-[25rem]")}><div><h1 className="hx max-w-xl text-[2.2rem] leading-[1.05] sm:text-[3.3rem]">Tell us what you feel.</h1><p className="mt-3 max-w-lg text-[1.0625rem] leading-relaxed text-white/75 sm:text-[1.15rem]">Or type a medicine, a test result or a question. You get a straight answer, and how soon to act.</p></div><div><AskBox onAsk={ask} action="Search" label="Search health" placeholder="fever and headache" className="max-w-none text-foreground" /><p className="mt-4 flex flex-wrap gap-2 text-[0.9375rem]">{TRY.map((t, i) => <button key={t} type="button" onClick={() => ask(t)} className={cn("rounded-full bg-white/10 px-3.5 py-1.5 font-semibold text-white/90 hover:bg-white/20", i === 3 && "max-sm:hidden")}>{t}</button>)}</p></div></header>
        {lead ? <Link to={newsPath(lead)} className={cn(tile, "group relative col-span-2 flex min-h-[17rem] items-end overflow-hidden bg-[hsl(var(--ink))] text-white max-lg:order-last lg:col-span-4")}><NewsPicture item={lead} eager width={960} className="absolute inset-0 h-full w-full transition-transform duration-700 group-hover:scale-105" /><span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" /><span className="relative p-6"><span className="text-[0.875rem] font-semibold text-white/85">{labelOf(lead)}, {newsAge(lead.created_at)}</span><span className="hx mt-1.5 block text-[1.3rem] leading-snug group-hover:underline">{lead.title}</span></span></Link> : <div aria-hidden className={cn(tile, "col-span-2 min-h-[17rem] animate-pulse bg-muted max-lg:order-last lg:col-span-4")} />}
        <Link to="/read-prescription" className={cn(tile, "group col-span-2 flex flex-col justify-between gap-8 bg-primary px-6 py-7 text-primary-foreground sm:px-8 lg:col-span-7")}><ScanText className="h-8 w-8" strokeWidth={1.8} aria-hidden /><span><span className="hx block text-[1.6rem] leading-tight group-hover:underline sm:text-[2rem]">What did the doctor write?</span><span className="mt-2 block max-w-lg text-[1.0625rem] leading-snug opacity-90">Take a photo of the prescription or the notes. You get each medicine, how to take it, and the illness in plain words.</span></span></Link>
        <Link to="/ask-a-doctor" className={cn(tile, "group col-span-2 flex flex-col justify-between gap-8 bg-foreground/[0.05] px-6 py-7 sm:px-8 lg:col-span-5")}><MessageCircleQuestion className="h-8 w-8 text-primary" strokeWidth={1.8} aria-hidden /><span><span className="hx block text-[1.6rem] leading-tight group-hover:underline sm:text-[2rem]">Ask a doctor</span><span className="mt-2 block text-[1.0625rem] leading-snug opacity-80">What it could be at once, then an answer from a professional.</span></span></Link>
        <AlertsTile className="col-span-2 lg:col-span-6" />
        <Link to="/medicines" className={cn(tile, "group flex flex-col justify-between gap-6 bg-foreground/[0.05] px-5 py-6 sm:px-6 lg:col-span-3")}><Pill className="h-7 w-7 text-primary" strokeWidth={1.8} aria-hidden /><span><span className="hx block text-[1.2rem] leading-tight group-hover:underline sm:text-[1.5rem]">Can I take these together?</span><span className="mt-1.5 block text-[0.9375rem] leading-snug opacity-90">Check two or more medicines</span></span></Link>
        <div className={cn(tile, "flex flex-col justify-between gap-6 bg-foreground/[0.05] px-5 py-6 sm:px-6 lg:col-span-3")}><Siren className="h-7 w-7 text-destructive" strokeWidth={1.8} aria-hidden /><div><a href={`tel:${c.ambulance}`} className="hx block text-[2.2rem] leading-none hover:underline sm:text-[2.75rem]"><span className="sr-only">Call an ambulance: </span>{c.ambulance}</a><p className="mt-2 text-[0.9375rem] leading-snug opacity-90">Ambulance{c.id ? `, ${c.name}` : ""}</p><Link to="/first-aid" className="mt-2 inline-block text-[0.9375rem] font-bold underline underline-offset-4">First aid</Link></div></div>
      </div>
      <Part><ul className="grid grid-cols-2 gap-x-8 gap-y-7 lg:grid-cols-4">{TOOLS.map(([to, Icon]) => { const p = HEALTH_PAGES.find((x) => x.to === to)!; return <li key={to}><Link to={to} className="group block sm:flex sm:gap-3.5"><Icon className="h-6 w-6 shrink-0 text-primary sm:mt-0.5" strokeWidth={1.8} aria-hidden /><span className="max-sm:mt-2 max-sm:block"><span className="block font-bold leading-snug group-hover:text-primary group-hover:underline">{p.name[0]}</span><span className="mt-0.5 block text-[0.9375rem] leading-snug text-foreground/65">{p.short[0]}</span></span></Link></li>; })}</ul></Part>
      <Part soft title="Symptoms people look up together" side={<More to="/symptoms">All symptoms</More>}><ul className="flex flex-wrap gap-2.5">{TOGETHER_LIST.filter((_, i) => i % 4 === 0).slice(0, 18).map((t, i) => <li key={t.to} className={cn(i > 9 && "max-sm:hidden")}><Link to={t.to} className="block rounded-full bg-background px-4 py-2 text-[0.9375rem] font-semibold ring-1 ring-foreground/10 hover:text-primary hover:ring-primary">{t.name}</Link></li>)}</ul></Part>
      {rest.length > 2 && <Part title="Health news" side={<More to="/news">All news</More>}><div className="hidden gap-x-7 gap-y-9 sm:grid sm:grid-cols-2 lg:grid-cols-4">{rest.slice(0, 4).map((n) => <NewsTile key={n.id} item={n} />)}</div><div className="divide-y divide-foreground/10 sm:hidden">{rest.slice(0, 4).map((n) => <NewsRow key={n.id} item={n} />)}</div></Part>}
      {(answers?.length ?? 0) > 3 && <Part soft title="People are asking" side={<More to="/questions">All questions</More>}><ul className="grid gap-x-12 sm:grid-cols-2">{answers!.slice(0, 8).map((n) => <li key={n.id} className="border-t hx-line py-3.5"><Link to={newsPath(n)} className="group block"><h3 className="font-bold leading-snug group-hover:text-primary group-hover:underline">{n.title}</h3><p className="mt-1 line-clamp-2 text-[0.9375rem] leading-relaxed text-foreground/65">{n.meta_description}</p></Link></li>)}</ul></Part>}
      <ContactBox about="my health" wide />
    </div>
  );
}
