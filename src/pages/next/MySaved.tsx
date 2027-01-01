import { useEffect } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { wrap } from "@/components/next/NextFrame";
import { DateLeaf, H2, Photo, StagePicker, placeOf } from "@/components/next/NextParts";
import { STAGES, toggleSaved, useMe, useSaved, type Opportunity } from "@/next/data";
import { daysTo, isOpen, isoDay, leftLabel, nextStep, pathOf } from "@/next/rules.js";
import { updateMetaTags, SITE_URL } from "@/lib/seo";
import { cn } from "@/lib/utils";

/** Everything the reader saved, by how far the application is, the nearest date first. */
export default function MySaved() {
  const me = useMe(), list = useSaved(), today = isoDay();
  useEffect(() => { updateMetaTags({ title: "Your Applications | OmpathPulse", description: "Everything you saved on OmpathPulse, with the next date of each and how far your application is. It is kept on your own device.", url: `${SITE_URL}/opportunities/mine`, type: "website" }); }, []);
  const date = (o: Opportunity) => nextStep(o, today)?.date ?? "9999", shown = (list ?? []).filter((o) => me.saved.includes(o.slug)).sort((a, b) => date(a).localeCompare(date(b)));
  return (
    <div className={cn(wrap, "pb-20 pt-9 sm:pt-14")}>
      <h1 className="hx text-[2.1rem] leading-[1.08] sm:text-[3.25rem]">Your applications</h1>
      {!me.saved.length ? <p className="mt-4 max-w-xl text-[1.125rem] leading-relaxed text-foreground/75">Nothing is saved yet. Tap the bookmark on anything you like, then keep track of it here. <Link to="/pulse" className="font-bold text-primary underline underline-offset-4">See what is open</Link></p>
        : <p className="mt-4 max-w-2xl text-[1.125rem] leading-relaxed text-foreground/75">Change the word beside each one as you go. The list stays on this device and nobody else sees it.</p>}
      {me.saved.length > 0 && !list && <div aria-hidden className="mt-10 animate-pulse space-y-4 motion-reduce:animate-none">{[1, 2, 3].map((n) => <div key={n} className="h-24 rounded-2xl bg-foreground/[0.07]" />)}</div>}
      {STAGES.map(([id, name]) => { const rows = shown.filter((o) => (me.stage[o.slug] ?? "") === id); return rows.length > 0 && (
        <section key={name} className="mt-11"><h2 className={H2}>{name}<span className="ml-3 text-foreground/45">{rows.length}</span></h2>
          <ul className="mt-3 divide-y divide-foreground/10">{rows.map((o) => { const open = isOpen(o, today), step = open ? nextStep(o, today) : null; return (
            <li key={o.slug} className="flex flex-wrap items-center gap-x-5 gap-y-3 py-4">
              <Link to={pathOf(o)} className="group flex min-w-0 flex-1 basis-[20rem] items-center gap-4">{step ? <DateLeaf iso={step.date} className="shrink-0 border hx-line shadow-none" /> : <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-muted"><Photo o={o} width={330} className="h-full w-full" /></span>}
                <span className="min-w-0"><span className="hx block text-[1.125rem] leading-snug underline-offset-4 group-hover:underline">{o.title}</span><span className="mt-1 block text-[0.9375rem] text-foreground/70">{step ? `${step.label}, ${leftLabel(daysTo(step.date, today)).toLowerCase()}. ` : open ? "" : "Closed. "}{placeOf(o)}</span></span></Link>
              <span className="flex items-center gap-1 max-sm:w-full"><StagePicker slug={o.slug} title={o.title} className="w-44 max-sm:flex-1" /><button type="button" aria-label={`Remove ${o.title}`} onClick={() => toggleSaved(o.slug)} className="flex h-11 w-11 items-center justify-center rounded-full text-foreground/60 hover:bg-foreground/[0.07] hover:text-foreground"><X className="h-5 w-5" aria-hidden /></button></span>
            </li>); })}</ul></section>); })}
    </div>
  );
}
