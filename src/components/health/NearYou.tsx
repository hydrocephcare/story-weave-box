import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink, MapPin } from "lucide-react";
import { CountryPick } from "@/components/health/HealthShell";
import { useCountry } from "@/health/country";
import { RINGS, authorityOf, nearby } from "@/health/nearby.js";
import { outbreaksNow } from "@/lib/healthNow.js";
import { newsAge } from "@/lib/news";
import { cn } from "@/lib/utils";

export type Near = { id: string; name: [string, string]; at: string; ring: number; where: string[]; known: { safe: [string, string] } | null };
/** The outbreaks of now, the nearest to the reader first. Null while they are read. */
export function useNearby(): Near[] | null {
  const c = useCountry(), [all, setAll] = useState<unknown[] | null>(null);
  useEffect(() => { let on = true; void outbreaksNow().then((l: unknown[]) => { if (on) setAll(l); }); return () => { on = false; }; }, []);
  return all && (nearby(all, c.name) as Near[]);
}
const DOT = ["bg-[#d0342c]", "bg-[#e08a1e]", "bg-foreground/30"];

/** What is spreading where the reader is, then near them, then in the world. One tap changes the country. */
export default function NearYou({ most = 6, className }: { most?: number; className?: string }) {
  const c = useCountry(), list = useNearby(), rings = RINGS(c.name), who = authorityOf(c.name), home = list?.filter((o) => o.ring === 0) ?? [];
  if (list && !list.length) return null;
  return (
    <section aria-label="Outbreaks near you" className={cn("grid gap-x-12 gap-y-6 lg:grid-cols-[19rem_minmax(0,1fr)]", className)}>
      <div>
        <p className="flex items-center gap-1.5 text-[0.9375rem] font-bold text-primary"><MapPin className="h-4 w-4" aria-hidden />Outbreaks near you</p>
        <h2 className="hx mt-1.5 text-[1.6rem] leading-[1.12] sm:text-[1.9rem]">{!c.id ? "Choose your country" : home.length === 1 ? `${home[0].name[0]}: the latest for ${c.name}` : home.length ? `${home.length} outbreaks to know about in ${c.name}` : `WHO reports no outbreak in ${c.name}`}</h2>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3"><CountryPick label="Your country" /><a href={who.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[0.9375rem] font-bold text-primary hover:underline">{who.name}<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a></div>
      </div>
      <ul className="grid min-w-0 content-start gap-3 sm:grid-cols-2">
        {!list && [0, 1, 2, 3].map((i) => <li key={i} aria-hidden className="h-[5.5rem] animate-pulse rounded-2xl bg-foreground/[0.05]" />)}
        {list?.slice(0, most).map((o) => (
          <li key={o.id} className="min-w-0"><Link to={`/outbreaks#${o.id}`} className="group flex h-full items-start gap-3.5 rounded-2xl bg-background px-5 py-4 ring-1 ring-foreground/10 transition-shadow hover:shadow-[0_14px_34px_-18px_rgb(6_40_38/0.45)] hover:ring-primary/50">
            <span className={cn("mt-2 h-2.5 w-2.5 shrink-0 rounded-full", DOT[o.ring])} aria-hidden />
            <span className="min-w-0 flex-1"><span className="block text-[0.8125rem] font-semibold text-foreground/60">{(o.ring === 0 ? `Names ${c.name}` : "") || rings[o.ring] || rings[2]}</span><span className="hx block text-[1.0625rem] leading-snug group-hover:text-primary">{o.name[0]}</span><span className="mt-0.5 block truncate text-[0.875rem] text-foreground/65">{o.where.slice(0, 3).join(", ")}{o.where.length ? ", " : ""}{newsAge(o.at)}</span></span>
            <ArrowRight className="mt-1.5 h-4 w-4 shrink-0 text-primary opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
          </Link></li>))}
      </ul>
    </section>
  );
}
