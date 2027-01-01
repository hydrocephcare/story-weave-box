import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown } from "lucide-react";
import { useCountry } from "@/health/country";
import { authorityOf } from "@/health/nearby.js";
import { regionsOf, standingIn } from "@/health/regions.js";
import { newsAge } from "@/lib/news";
import { cn } from "@/lib/utils";

type Alert = { id: string; name: string; topic: string; regions: string[]; title: string; to: string; at: string };
type Standing = { id: string; name: string; topic: string; why: string };
const asked = new Map<string, Promise<Alert[]>>();
/** What our reports say about the counties or states of a country. Asked for once in a visit. */
export const alertsIn = (id: string) => {
  const have = asked.get(id); if (have) return have;
  const got = fetch(`/api/near?country=${id}`, { signal: AbortSignal.timeout(12_000) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((j) => (Array.isArray(j?.list) ? (j.list as Alert[]) : []));
  asked.set(id, got); got.catch(() => asked.delete(id));
  return got;
};
const keyOf = (id: string) => `ompath_region_${id}`;
const kept = (id: string) => { try { return localStorage.getItem(keyOf(id)) ?? ""; } catch { return ""; } };

/** The reader's country from the inside: which illness is reported in which county or state, and what is always a risk in theirs. */
export default function LocalAlerts({ className }: { className?: string }) {
  const c = useCountry(), parts = regionsOf(c.id), [got, setGot] = useState<{ id: string; list: Alert[]; failed?: boolean } | null>(null), [region, setRegion] = useState(() => kept(c.id));
  useEffect(() => { let on = true; setRegion(kept(c.id)); if (regionsOf(c.id)) alertsIn(c.id).then((list) => { if (on) setGot({ id: c.id, list }); }, () => { if (on) setGot({ id: c.id, list: [], failed: true }); }); return () => { on = false; }; }, [c.id]);
  if (!parts) return null;
  const all = got?.id === c.id ? got.list : null, here = parts.names.includes(region) ? region : "";
  const list = (all ?? []).filter((a) => !here || a.regions.includes(here)), always = (here ? standingIn(c.id, here) : []) as Standing[], who = authorityOf(c.name);
  // without an answer nothing is claimed about any county
  if (got?.id === c.id && got.failed) return null;
  if (all && !all.length && !here && c.id !== "KE") return null;
  const choose = (v: string) => { setRegion(v); try { localStorage.setItem(keyOf(c.id), v); } catch { /* kept for this visit */ } };
  const place = here ? `${here}${c.id === "KE" ? " County" : ""}` : c.name;
  return (
    <section aria-label={`Illness by ${parts.one}`} className={className}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <h2 className="hx text-[1.45rem] leading-[1.15] sm:text-[1.7rem]">{here ? `Be careful of this in ${place}` : `Which ${parts.many} are affected?`}</h2>
        <label className="relative inline-flex h-11 items-center rounded-lg bg-background font-bold ring-1 ring-foreground/15"><span className="sr-only">Your {parts.one}</span>
          <select value={here} onChange={(e) => choose(e.target.value)} className="h-full min-w-[13rem] cursor-pointer appearance-none rounded-lg bg-transparent pl-4 pr-10 text-base outline-none focus-visible:ring-2 focus-visible:ring-primary"><option value="" className="text-slate-900">All {parts.many}</option>{parts.names.map((n) => <option key={n} className="text-slate-900">{n}</option>)}</select>
          <ChevronDown className="pointer-events-none absolute right-3.5 h-4 w-4" aria-hidden /></label>
      </div>
      {!all && <div aria-hidden className="mt-5 space-y-3">{[0, 1].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-foreground/[0.05]" />)}</div>}
      {all && (list.length > 0 || always.length > 0) && <ul className="mt-5 border-t hx-line">
        {list.map((a) => <li key={a.id} className="border-b hx-line"><Link to={a.to} className="group grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-baseline">
          <span className="hx text-[1.125rem] leading-snug group-hover:text-primary">{a.name}</span>
          <span className="text-base leading-relaxed">{a.regions.map((r, i) => <span key={r} className={cn(r === here && "font-bold")}>{i ? ", " : ""}{r}</span>)}</span>
          <span className="inline-flex items-center gap-1.5 text-[0.9375rem] text-foreground/60">Reported {newsAge(a.at)}<ArrowRight className="h-4 w-4 text-primary" aria-hidden /></span></Link></li>)}
        {always.filter((s) => !list.some((a) => a.id === s.id)).map((s) => <li key={s.id} className="border-b hx-line"><Link to={`/topic/${s.topic}`} className="group grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-baseline"><span className="hx text-[1.125rem] leading-snug group-hover:text-primary">{s.name}</span><span className="text-base leading-relaxed">{s.why}</span><ArrowRight className="hidden h-4 w-4 text-primary sm:block" aria-hidden /></Link></li>)}
      </ul>}
      {all && !list.length && !always.length && <p className="mt-5 max-w-2xl text-[1.0625rem] leading-relaxed text-foreground/80">No report of the last 60 days names an outbreak in {place}. New cases can come before a report does, so ask your nearest health facility or see <a href={who.url} target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline underline-offset-4">{who.name}</a>.</p>}
    </section>
  );
}
