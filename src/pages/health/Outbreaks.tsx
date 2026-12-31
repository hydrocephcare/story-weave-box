import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, ExternalLink } from "lucide-react";
import HealthShell, { H2 } from "@/components/health/HealthShell";
import { NewsTile } from "@/components/news/NewsCard";
import { KNOWN, isAbout, readOutbreaks } from "@/health/outbreaks.js";
import { useSay } from "@/health/lang";
import { QUESTIONS_CATEGORY, newsDate, newsPath, useNews } from "@/lib/news";
import { cn } from "@/lib/utils";

type Pair = [string, string];
type Known = { id: string; name: Pair; topic: string; spread: Pair; signs: Pair; safe: Pair };
type Report = { place: string; title: string; at: string; url: string };
type Outbreak = { id: string; name: Pair; known: Known | null; reports: Report[]; places: string[]; kenya: boolean; at: string };

function Facts({ of: k }: { of: Known }) {
  const say = useSay();
  return <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-3">{([[["How it spreads", "Jinsi unavyoenea"], k.spread], [["Signs", "Dalili"], k.signs], [["Stay safe", "Jikinge"], k.safe]] as [Pair, Pair][]).map(([h, t]) => <div key={h[0]}><dt className="text-base font-bold">{say(h)}</dt><dd className="mt-1 text-[1.0625rem] leading-relaxed">{say(t)}</dd></div>)}</dl>;
}

/** The outbreaks WHO reports now, read from WHO when the page opens, with what each one is and our own pages about it. */
export default function Outbreaks() {
  const say = useSay();
  const [list, setList] = useState<Outbreak[] | null>(null), [failed, setFailed] = useState(false);
  const news = useNews(200), answers = useNews(1000, QUESTIONS_CATEGORY);
  useEffect(() => { let on = true; readOutbreaks().then((l) => { if (on) setList(l as Outbreak[]); }, () => { if (on) { setList([]); setFailed(true); } }); return () => { on = false; }; }, []);
  const latest = (news ?? []).filter((n) => (list?.length ? list : (KNOWN as unknown as Known[]).map((k) => ({ known: k, name: k.name }))).some((o) => isAbout(o, n.title))).slice(0, 6);
  const now = new Set((list ?? []).map((o) => o.id)), others = (KNOWN as unknown as Known[]).filter((k) => !now.has(k.id));
  return (
    <HealthShell path="/outbreaks" about="an outbreak" title={["Outbreaks now", "Milipuko ya magonjwa sasa"]} lead={["The outbreaks the World Health Organization has reported in the last 90 days, where they are, and how to stay safe.", "Milipuko iliyoripotiwa na Shirika la Afya Duniani katika siku 90 zilizopita, mahali ilipo, na jinsi ya kujikinga."]}>
      {!list && <div aria-hidden className="space-y-4">{[0, 1, 2].map((i) => <div key={i} className="h-40 animate-pulse rounded-2xl bg-muted" />)}</div>}
      {failed && <p role="status" className="text-lg">{say(["The list of the World Health Organization cannot be reached right now.", "Orodha ya Shirika la Afya Duniani haipatikani kwa sasa."])} <a href="https://www.who.int/emergencies/disease-outbreak-news" target="_blank" rel="noopener noreferrer" className="font-bold text-primary hover:underline">{say(["See it at WHO", "Itazame WHO"])}</a></p>}
      <ol className="space-y-5">{(list ?? []).map((o) => {
        const inKenya = o.reports.find((r) => /\bKenya\b/.test(r.place)), ours = (answers ?? []).filter((n) => isAbout(o, n.title)).slice(0, 4);
        return (
          <li key={o.id} id={o.id} className={cn("scroll-mt-24 rounded-2xl border px-5 py-6 sm:px-8 sm:py-7", o.kenya ? "border-2 border-[#8f1d1d]" : "border-border")}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><h2 className="font-serif text-[1.75rem] font-bold leading-tight sm:text-[2.1rem]">{say(o.name)}</h2><time dateTime={o.at} className="text-base text-muted-foreground">{newsDate(o.at)}</time></div>
            {o.places.length > 0 && <p className="mt-1.5 text-lg font-semibold text-foreground/80">{o.places.join(", ")}</p>}
            {inKenya && <p className="mt-3 inline-block rounded-lg bg-[#8f1d1d] px-4 py-2 text-base font-bold text-white">{say(["Kenya was named in the WHO report of", "Kenya ilitajwa katika ripoti ya WHO ya"])} {newsDate(inKenya.at)}</p>}
            {o.known && <Facts of={o.known} />}
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-base font-bold text-primary">
              <a href={o.reports[0].url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:underline">{say(["Latest WHO report", "Ripoti mpya ya WHO"])}<ExternalLink className="h-4 w-4" aria-hidden /></a>
              {o.known && <Link to={`/topic/${o.known.topic}`} className="hover:underline">{say(["Read the full topic", "Soma mada kamili"])}</Link>}
            </div>
            {ours.length > 0 && <ul className="mt-4 divide-y divide-border border-t border-border">{ours.map((n) => <li key={n.id}><Link to={newsPath(n)} className="flex items-center justify-between gap-3 py-3 text-[1.0625rem] font-semibold hover:text-primary">{n.title}<ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /></Link></li>)}</ul>}
          </li>
        );
      })}</ol>
      {latest.length >= 3 && <><H2>{say(["In the news", "Kwenye habari"])}</H2><div className="mt-5 grid gap-x-7 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{latest.slice(0, latest.length >= 6 ? 6 : 3).map((n) => <NewsTile key={n.id} item={n} />)}</div></>}
      {others.length > 0 && <><H2>{say(["Other outbreak diseases", "Magonjwa mengine ya mlipuko"])}</H2><div className="mt-3 divide-y divide-border border-y border-border">{others.map((k) => <details key={k.id} id={k.id} className="group py-4"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-xl font-bold hover:text-primary">{say(k.name)}<ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden /></summary><Facts of={k} /><Link to={`/topic/${k.topic}`} className="mt-3 inline-block text-base font-bold text-primary hover:underline">{say(["Read the full topic", "Soma mada kamili"])}</Link></details>)}</div></>}
    </HealthShell>
  );
}
