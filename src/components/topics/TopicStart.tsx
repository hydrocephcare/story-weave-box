import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { plainPage } from "@/health/covered.js";
import { conditionOf } from "@/health/think.js";
import { useWebMedia } from "@/lib/webMedia";

type Condition = { name: string; what: string; clue: string; tests: string; plan: string };
/** The first screen of a topic whose full notes are not here yet: the short answers that the site already has about it. */
export default function TopicStart({ slug, name }: { slug: string; name: string }) {
  const page = plainPage(slug, name) as { to: string; name: string; kind: string } | null | undefined;
  const c = page?.kind === "condition" ? (conditionOf(page.to.split("/").pop()) as Condition | undefined) : undefined;
  const media = useWebMedia(c ? "" : name);
  if (c) return (
    <section aria-label={`${name} in short`} className="overflow-hidden rounded-3xl bg-primary/[0.08]">
      <div className="px-6 py-6 sm:px-8 sm:py-8"><h2 className="text-lg font-bold">What is {page!.name}?</h2><p className="mt-2 max-w-3xl text-lg leading-relaxed sm:text-xl">{c.what}</p></div>
      <dl className="grid border-t border-foreground/10 md:grid-cols-3">{([["What points to it?", c.clue], ["How is it confirmed?", c.tests], ["How is it treated?", c.plan]] as const).map(([q, a]) => <div key={q} className="border-b border-foreground/10 px-6 py-5 last:border-b-0 sm:px-8 md:border-b-0 md:border-r md:last:border-r-0"><dt className="font-bold">{q}</dt><dd className="mt-1.5 text-base leading-relaxed text-foreground/80">{a}</dd></div>)}</dl>
      <Link to={page!.to} className="group flex items-center justify-between gap-4 bg-primary px-6 py-4 font-bold text-primary-foreground sm:px-8">Symptoms, home care and when to get help<ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden /></Link>
    </section>
  );
  if (!media?.extract) return null;
  return <section aria-label={`${name} in short`} className="rounded-3xl bg-primary/[0.08] px-6 py-6 sm:px-8 sm:py-8"><h2 className="text-lg font-bold">In short</h2><p className="mt-2 max-w-3xl text-lg leading-relaxed">{media.extract}</p></section>;
}
