import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { findPages } from "@/lib/healthFind";
import { cn } from "@/lib/utils";

/** The pages of the health site about what was typed, each with its answer in one or two sentences. Nothing when there is none. */
export default function PagesAbout({ typed, className = "" }: { typed: string; className?: string }) {
  const [first, ...more] = findPages(typed);
  if (!first) return null;
  return (
    <section aria-label={`Pages about ${first.name}`} className={cn("grid gap-3 lg:grid-cols-[1.6fr_1fr]", !more.length && "lg:grid-cols-1", className)}>
      <Link to={first.to} className="group flex flex-col rounded-3xl bg-primary px-6 py-6 text-primary-foreground sm:px-8 sm:py-7"><span className="text-[0.9375rem] font-bold opacity-80">{first.kind}</span><span className="hx mt-1 text-[1.5rem] leading-tight group-hover:underline sm:text-[1.85rem]">{first.name}</span>{first.about && <span className="mt-3 max-w-2xl text-[1.0625rem] leading-relaxed opacity-95">{first.about}</span>}<span className="mt-auto inline-flex items-center gap-2 pt-5 font-bold">Read the page<ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden /></span></Link>
      {more.length > 0 && <ul className="hx-soft flex flex-col justify-center rounded-3xl px-6 py-3">{more.slice(0, 4).map((h) => <li key={h.to} className="border-b hx-line last:border-0"><Link to={h.to} className="group flex items-center justify-between gap-4 py-3"><span><span className="block font-bold leading-snug group-hover:text-primary">{h.name}</span><span className="text-[0.9375rem] text-foreground/65">{h.kind}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden /></Link></li>)}</ul>}
    </section>
  );
}
