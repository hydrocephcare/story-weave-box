import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, ExternalLink } from "lucide-react";
import HealthShell, { CountryPick, More, Part } from "@/components/health/HealthShell";
import LocalAlerts from "@/components/health/LocalAlerts";
import { NewsTile } from "@/components/news/NewsCard";
import { useCountry } from "@/health/country";
import { nearby } from "@/health/nearby.js";
import { KNOWN, isAbout, readOutbreaks } from "@/health/outbreaks.js";
import { nearness } from "@/lib/forReader.js";
import { QUESTIONS_CATEGORY, newsDate, newsPath, useNews } from "@/lib/news";

type Pair = [string, string];
type Known = { id: string; name: Pair; topic: string; spread: Pair; signs: Pair; safe: Pair };
type Report = { place: string; title: string; at: string; url: string };
export type Outbreak = { id: string; name: Pair; known: Known | null; reports: Report[]; places: string[]; at: string };
const DISEASES = KNOWN as unknown as Known[];

const Facts = ({ of: k }: { of: Known }) => <dl className="grid gap-6 md:grid-cols-3 md:gap-9">{[["How it spreads", k.spread], ["Signs", k.signs], ["Stay safe", k.safe]].map(([h, t]) => <div key={h as string}><dt className="text-base font-bold text-primary">{h}</dt><dd className="mt-2 text-base leading-relaxed">{t[0]}</dd></div>)}</dl>;

/** The outbreaks WHO reports now, read from WHO when the page opens. The reader's own country is answered first. */
export default function Outbreaks() {
  const [read, setList] = useState<Outbreak[] | null>(null), [failed, setFailed] = useState(false), country = useCountry(), list = useMemo(() => read && (nearby(read, country.name) as Outbreak[]), [read, country.name]);
  const news = useNews(200), answers = useNews(1000, QUESTIONS_CATEGORY);
  useEffect(() => { let on = true; readOutbreaks().then((l) => { if (on) setList(l as Outbreak[]); }, () => { if (on) { setList([]); setFailed(true); } }); return () => { on = false; }; }, []);
  const latest = (news ?? []).filter((n) => nearness(n, country.name) < 2).sort((a, b) => nearness(a, country.name) - nearness(b, country.name)).filter((n) => (list?.length ? list : DISEASES.map((k) => ({ known: k, name: k.name }))).some((o) => isAbout(o, n.title))).slice(0, 3);
  const now = new Set((list ?? []).map((o) => o.id)), others = DISEASES.filter((k) => !now.has(k.id)), here = country.id ? (list ?? []).filter((o) => o.reports.some((r) => r.place.toLowerCase().includes(country.name.toLowerCase()))) : [];
  return (
    <HealthShell path="/outbreaks" about="an outbreak" title="Outbreaks right now" lead="What the World Health Organization has reported in the last 90 days, and how to stay safe." hero={<div className="flex flex-wrap items-center gap-x-5 gap-y-4"><CountryPick light label="Your country" />{list && !failed && country.id && <p className="text-[1.0625rem] font-semibold">{here.length ? <>WHO has named {country.name} for {here.map((o, i) => <span key={o.id}>{i > 0 && ", "}<a href={`#${o.id}`} className="underline underline-offset-4">{o.name[0]}</a></span>)}</> : `No WHO report names ${country.name}.`}</p>}</div>}>
      <Part soft><LocalAlerts /></Part>
      <Part>
        {!list && <div aria-hidden className="space-y-5">{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-foreground/[0.05]" />)}</div>}
        {failed && <p role="status" className="text-[1.0625rem]">The WHO list cannot be reached right now. <a href="https://www.who.int/emergencies/disease-outbreak-news" target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline underline-offset-4">See it at WHO</a></p>}
        <ol>{(list ?? []).map((o, i) => { const ours = (answers ?? []).filter((n) => isAbout(o, n.title)).slice(0, 3); return (
          <li key={o.id} id={o.id} className="scroll-mt-24 border-b hx-line"><details open={i === 0} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-5 py-6 [&::-webkit-details-marker]:hidden"><span><span className="hx block text-[1.35rem] leading-[1.1] group-hover:text-primary sm:text-[1.75rem]">{o.name[0]}</span><span className="mt-3 block text-base text-foreground/65">{o.places.length ? `${o.places.join(", ")}. ` : ""}<time dateTime={o.at}>{newsDate(o.at)}</time></span></span><ChevronDown className="h-8 w-8 shrink-0 text-primary transition-transform group-open:rotate-180" aria-hidden /></summary>
            <div className="pb-9 pt-3">{o.known && <Facts of={o.known} />}
              {ours.length > 0 && <ul className="mt-6 space-y-4">{ours.map((n) => <li key={n.id}><Link to={newsPath(n)} className="inline-flex items-start gap-3 text-[1.0625rem] font-semibold leading-snug hover:text-primary"><ArrowRight className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />{n.title}</Link></li>)}</ul>}
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-4"><a href={o.reports[0].url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-base font-bold text-primary">Latest WHO report<ExternalLink className="h-5 w-5" aria-hidden /></a>{o.known && <More to={`/topic/${o.known.topic}`}>Read the full topic</More>}</div></div>
          </details></li>); })}</ol>
      </Part>
      {latest.length === 3 && <Part soft title="In the news" side={<More to="/news">All news</More>}><div className="grid gap-6 md:grid-cols-3">{latest.map((n) => <NewsTile key={n.id} item={n} />)}</div></Part>}
      {others.length > 0 && <Part title="Other diseases that cause outbreaks"><div className="grid gap-x-8 md:grid-cols-2">{others.map((k) => <details key={k.id} id={k.id} className="group border-b hx-line py-6"><summary className="hx flex cursor-pointer list-none items-center justify-between gap-4 text-[1.2rem] hover:text-primary [&::-webkit-details-marker]:hidden">{k.name[0]}<ChevronDown className="h-6 w-6 shrink-0 text-primary transition-transform group-open:rotate-180" aria-hidden /></summary><div className="space-y-4 pt-5 text-base leading-relaxed"><p><b>How it spreads.</b> {k.spread[0]}</p><p><b>Signs.</b> {k.signs[0]}</p><p><b>Stay safe.</b> {k.safe[0]}</p><More to={`/topic/${k.topic}`}>Read the full topic</More></div></details>)}</div></Part>}
    </HealthShell>
  );
}
