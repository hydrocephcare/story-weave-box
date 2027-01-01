import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/next/NextParts";
import { useOpen, useWho, type Opportunity } from "@/next/data";
import { arrange, fits } from "@/next/rules.js";

/** OmpathPulse on the front page: what closes soonest, the reader's own country first. Nothing is shown when nothing can be read. */
export default function HomeNext() {
  const { list, failed } = useOpen(), who = useWho(), { home, away } = arrange((list ?? []).filter((o) => fits(o, who).ok), who) as { home: Opportunity[]; away: Opportunity[] };
  const near = home.slice(0, 4), shown = [...near, ...away.slice(0, 6 - near.length)];
  if (failed || (list && shown.length < 3)) return null;
  return (
    <section className="mx-auto w-full max-w-[1280px] px-5 pt-14 sm:pt-24" aria-labelledby="home-next">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3"><div><h2 id="home-next" className="hx text-[1.9rem] leading-tight sm:text-[2.75rem]">Apply before it closes</h2><p className="mt-2 max-w-xl text-lg leading-relaxed text-muted-foreground">Scholarships, conferences, hackathons and jobs for health students and graduates.</p></div><Link to="/pulse" className="inline-flex items-center gap-1.5 pb-1 text-base font-bold text-primary sm:text-lg">{list ? `See all ${list.length}` : "See all"}<ArrowRight className="h-5 w-5" aria-hidden /></Link></div>
      <div className="mt-8 grid gap-x-6 gap-y-10 sm:mt-10 sm:grid-cols-2 lg:grid-cols-3">{list ? shown.slice(0, shown.length >= 6 ? 6 : 3).map((o) => <Card key={o.slug} o={o} />) : [0, 1, 2].map((i) => <div key={i} aria-hidden className="aspect-[3/2] animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" />)}</div>
    </section>
  );
}
