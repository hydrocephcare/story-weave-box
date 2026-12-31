import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, Phone } from "lucide-react";
import ContactBox from "@/components/health/ContactBox";
import { COUNTRIES, setCountry, useCountry } from "@/health/country";
import { HEALTH_PAGES } from "@/health/pages.js";
import { PAGE_META } from "@/lib/pageMeta";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const wrap = "mx-auto w-full max-w-[1280px] px-6 sm:px-10";
export const button = "inline-flex h-14 items-center justify-center gap-2.5 rounded-full px-8 text-lg font-bold transition-colors disabled:opacity-40";
export const solid = cn(button, "bg-primary text-primary-foreground hover:bg-primary/90");
export const quiet = cn(button, "bg-foreground/[0.07] hover:bg-foreground/[0.12]");
export const field = "mt-2.5 h-16 w-full rounded-2xl border-2 border-transparent bg-foreground/[0.06] px-5 text-xl font-normal outline-none transition-colors focus:border-primary focus:bg-background";

/** One full-width part of a page. `soft` gives it a quiet background, so parts are told apart by space and tone and not by boxes. */
export function Part({ title, lead, soft, id, side, className, children }: { title?: ReactNode; lead?: ReactNode; soft?: boolean; id?: string; side?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section id={id} className={cn("scroll-mt-20 py-16 sm:py-28", soft && "hx-soft", className)}>
      <div className={wrap}>
        {title && <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4"><div><h2 className="hx max-w-3xl text-[2.1rem] leading-[1.1] sm:text-[3.25rem]">{title}</h2>{lead && <p className="mt-4 max-w-2xl text-xl leading-relaxed text-foreground/70">{lead}</p>}</div>{side}</div>}
        <div className={title ? "mt-10 sm:mt-14" : undefined}>{children}</div>
      </div>
    </section>
  );
}
export const More = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className="group inline-flex items-center gap-2 text-lg font-bold text-primary">{children}<ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden /></Link>;

/** The reader's country, for numbers and schedules. */
export function CountryPick({ light = false, label = "Country" }: { light?: boolean; label?: string }) {
  const c = useCountry();
  return (
    <label className={cn("relative inline-flex h-12 max-w-full items-center rounded-full text-lg font-bold", light ? "bg-white/15 text-white" : "bg-foreground/[0.07]")}>
      <span className="sr-only">{label}</span>
      <select value={c.id} onChange={(e) => setCountry(e.target.value)} className="h-full max-w-[17rem] cursor-pointer appearance-none rounded-full bg-transparent pl-6 pr-12 outline-none focus-visible:ring-2 focus-visible:ring-current"><option value="" className="text-slate-900">Another country</option>{COUNTRIES.map((x) => <option key={x.id} value={x.id} className="text-slate-900">{x.name}</option>)}</select>
      <ChevronDown className="pointer-events-none absolute right-5 h-5 w-5" aria-hidden />
    </label>
  );
}
/** One tap to the ambulance of the reader's country. */
export function EmergencyBar({ className }: { className?: string }) {
  const c = useCountry();
  return (
    <div className={cn("rounded-[2rem] bg-[#c0322b] px-7 py-8 text-white sm:flex sm:items-center sm:justify-between sm:gap-8 sm:px-12 sm:py-10", className)}>
      <div><a href={`tel:${c.ambulance}`} className="hx inline-flex items-center gap-4 text-[3.4rem] leading-none sm:text-[5rem]"><Phone className="h-9 w-9 sm:h-12 sm:w-12" aria-hidden /><span className="sr-only">Call an ambulance: </span>{c.ambulance}</a>
        <p className="mt-3 text-lg text-white/90">{c.id ? `Ambulance in ${c.name}${c.police !== c.ambulance ? `. Police ${c.police}` : ""}` : "Works from a mobile phone in most countries. Choose yours to be sure."}</p></div>
      <div className="mt-6 sm:mt-0"><CountryPick light label="Your country" /></div>
    </div>
  );
}

const AFTER: Record<string, string[]> = {
  "/symptom-checker": ["/first-aid", "/questions", "/get-help"], "/first-aid": ["/get-help", "/symptom-checker", "/medicines"], "/medicines": ["/lab-results", "/questions", "/visit-plan"], "/health-calculators": ["/lab-results", "/questions", "/visit-plan"], "/lab-results": ["/health-calculators", "/visit-plan", "/questions"],
  "/vaccines": ["/outbreaks", "/questions", "/visit-plan"], "/outbreaks": ["/news", "/vaccines", "/symptom-checker"], "/visit-plan": ["/medicines", "/lab-results", "/symptom-checker"], "/wellbeing": ["/questions", "/visit-plan", "/get-help"], "/get-help": ["/first-aid", "/symptom-checker", "/wellbeing"], "/how-we-write": ["/questions", "/news", "/symptom-checker"],
};
/** The three pages a reader most often needs after this one. */
export function Next({ path }: { path: string }) {
  const list = (AFTER[path] ?? AFTER[`/${path.split("/")[1]}`] ?? ["/symptom-checker", "/questions", "/first-aid"]).map((to) => HEALTH_PAGES.find((p) => p.to === to)!);
  return (
    <nav aria-label="Go on to" className="site-frame border-t hx-line">
      <ul className={cn(wrap, "grid md:grid-cols-3")}>{list.map((p, i) => <li key={p.to} className={cn("border-b hx-line md:border-b-0", i > 0 && "md:border-l")}><Link to={p.to} className={cn("group block py-9 sm:py-14 md:pr-10", i > 0 && "md:pl-10")}><span className="hx block text-[1.6rem] leading-tight transition-colors group-hover:text-primary sm:text-[1.9rem]">{p.name[0]}</span><span className="mt-2.5 block text-lg leading-snug text-foreground/65">{p.short[0]}</span><ArrowRight className="mt-6 h-6 w-6 text-primary transition-transform group-hover:translate-x-2" aria-hidden /></Link></li>)}</ul>
    </nav>
  );
}

/** The frame of a health page: a large opening with room for the page's main tool, the page itself, someone to ask, and where to go next. */
export default function HealthShell({ path, title, lead, about, meta, crumb, contact = true, hero, tone = "soft", children }: { path: string; title: string; lead?: ReactNode; about?: string; meta?: { title: string; description: string }; crumb?: { to: string; label: string }; contact?: boolean; hero?: ReactNode; tone?: "soft" | "ink" | "plain"; children?: ReactNode }) {
  const head = meta ?? PAGE_META[path], pageTitle = head?.title, description = head?.description;
  useEffect(() => { if (pageTitle) updateMetaTags({ title: pageTitle, description: description ?? "", url: `${SITE_URL}${path}`, type: "website" }); }, [pageTitle, description, path]);
  return (
    <div className="site-health">
      <header className={cn(tone === "ink" ? "bg-[hsl(var(--ink))] text-white dark:bg-[hsl(195_45%_9%)]" : tone === "soft" && "hx-soft")}>
        <div className={cn(wrap, "pb-14 pt-12 sm:pb-24 sm:pt-24")}>
          {crumb && <Link to={crumb.to} className="mb-6 inline-flex items-center gap-2 text-lg font-bold text-primary"><ArrowRight className="h-5 w-5 rotate-180" aria-hidden />{crumb.label}</Link>}
          <h1 className="hx max-w-5xl text-[2.9rem] leading-[1.04] sm:text-[5rem] sm:leading-[1]">{title}</h1>
          {lead && <p className={cn("mt-6 max-w-2xl text-xl leading-relaxed sm:text-[1.5rem] sm:leading-[1.5]", tone === "ink" ? "text-white/75" : "text-foreground/70")}>{lead}</p>}
          {hero && <div className="mt-10 sm:mt-14">{hero}</div>}
        </div>
      </header>
      {children}
      {contact && <ContactBox about={about ?? title.toLowerCase()} wide />}
      <Next path={path} />
    </div>
  );
}
