import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { wrap } from "@/components/next/NextFrame";
import { H2 } from "@/components/next/NextParts";
import { useCountry } from "@/health/country";
import { countryOf } from "@/health/countries.js";
import { GROUPS } from "@/next/groups.js";
import { FIXED } from "@/next/pages.js";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

/** Associations to join, the reader's own country first. */
export default function HealthGroups() {
  const country = useCountry();
  useEffect(() => { updateMetaTags({ ...FIXED["/health-groups"], url: `${SITE_URL}/health-groups`, type: "website" }); }, []);
  const places = [...new Set([country.id, "", ...GROUPS.map((g) => g.country)])].filter((c) => GROUPS.some((g) => g.country === c));
  return (
    <div className={cn(wrap, "pb-20 pt-9 sm:pt-14")}>
      <h1 className="hx max-w-3xl text-[2.1rem] leading-[1.08] sm:text-[3.25rem]">Find your people</h1>
      <p className="mt-4 max-w-2xl text-[1.125rem] leading-relaxed text-foreground/75">Most camps, exchanges and trainings are announced inside an association first. Join one, and ask for its WhatsApp group when you do.</p>
      {places.map((c) => <section key={c || "world"} className="mt-12"><h2 className={H2}>{c ? `In ${countryOf(c).name}` : "Worldwide"}</h2><ul className="mt-4 grid gap-x-14 border-t hx-line md:grid-cols-2">{GROUPS.filter((g) => g.country === c).map((g) => <li key={g.name} className="flex flex-col border-b hx-line py-6"><h3 className="hx text-[1.2rem] leading-snug">{g.name}</h3><p className="mt-1.5 text-base leading-relaxed text-foreground/75">{g.about}</p><dl className="mt-3 space-y-1 text-base"><div className="flex gap-3"><dt className="w-12 shrink-0 text-foreground/60">For</dt><dd className="font-semibold">{g.who}</dd></div><div className="flex gap-3"><dt className="w-12 shrink-0 text-foreground/60">Cost</dt><dd className="font-semibold">{g.cost}</dd></div></dl><a href={g.url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-base font-bold text-primary hover:underline">Open their page<ArrowUpRight className="h-4 w-4" aria-hidden /></a></li>)}</ul></section>)}
      <p className="mt-12 text-[1.0625rem]">Is your association missing? <Link to="/add-opportunity" className="font-bold text-primary underline underline-offset-4">Tell us about it</Link></p>
    </div>
  );
}
