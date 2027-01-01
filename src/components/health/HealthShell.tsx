import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, Phone } from "lucide-react";
import ContactBox from "@/components/health/ContactBox";
import { COUNTRIES, setCountry, useCountry } from "@/health/country";
import { HEALTH_PAGES } from "@/health/pages.js";
import { PAGE_META } from "@/lib/pageMeta";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const wrap = "mx-auto w-full max-w-[1180px] px-5 sm:px-8";
export const button = "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-5 text-base font-bold transition-colors disabled:opacity-40";
export const solid = cn(button, "bg-primary text-primary-foreground hover:bg-primary/90");
export const quiet = cn(button, "bg-foreground/[0.07] hover:bg-foreground/[0.12]");
export const field = "mt-1.5 h-12 w-full rounded-lg border hx-line bg-background px-4 text-[1.0625rem] font-normal outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20";
export const h2 = "hx text-[1.5rem] leading-tight sm:text-[1.75rem]";

/** One full-width part of a page. `soft` gives it a quiet background, so parts are told apart by tone and not by boxes. */
export function Part({ title, lead, soft, id, side, className, children }: { title?: ReactNode; lead?: ReactNode; soft?: boolean; id?: string; side?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section id={id} className={cn("scroll-mt-16 py-10 sm:py-14", soft && "hx-soft", className)}>
      <div className={wrap}>
        {title && <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3"><div><h2 className={h2}>{title}</h2>{lead && <p className="mt-1.5 max-w-2xl text-[1.0625rem] leading-relaxed text-foreground/70">{lead}</p>}</div>{side}</div>}
        <div className={title ? "mt-6" : undefined}>{children}</div>
      </div>
    </section>
  );
}
export const More = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className="group inline-flex items-center gap-1.5 text-base font-bold text-primary hover:underline">{children}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden /></Link>;

export function CountryPick({ light, label = "Country" }: { light?: boolean; label?: string }) {
  const c = useCountry();
  return (
    <label className={cn("relative inline-flex h-10 max-w-full items-center rounded-lg text-base font-bold", light ? "bg-white/15 text-white" : "bg-foreground/[0.07]")}>
      <span className="sr-only">{label}</span>
      <select value={c.id} onChange={(e) => setCountry(e.target.value)} className="h-full max-w-[15rem] cursor-pointer appearance-none rounded-lg bg-transparent pl-4 pr-10 outline-none focus-visible:ring-2 focus-visible:ring-current"><option value="" className="text-slate-900">Another country</option>{COUNTRIES.map((x) => <option key={x.id} value={x.id} className="text-slate-900">{x.name}</option>)}</select>
      <ChevronDown className="pointer-events-none absolute right-3.5 h-4 w-4" aria-hidden />
    </label>
  );
}
/** One tap to the ambulance of the reader's country. */
export function EmergencyBar({ className }: { className?: string }) {
  const c = useCountry();
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-xl bg-[#b3261e] px-6 py-5 text-white", className)}>
      <div className="flex items-center gap-5"><a href={`tel:${c.ambulance}`} className="hx inline-flex items-center gap-3 text-[2.25rem] leading-none"><Phone className="h-6 w-6" aria-hidden /><span className="sr-only">Call an ambulance: </span>{c.ambulance}</a>
        <p className="max-w-xs text-base leading-snug text-white/90">{c.id ? `Ambulance in ${c.name}${c.police !== c.ambulance ? `. Police ${c.police}` : ""}` : "Works from a mobile phone in most countries. Choose yours to be sure."}</p></div>
      <CountryPick light label="Your country" />
    </div>
  );
}

const AFTER: Record<string, string[]> = {
  "/ask-a-doctor": ["/symptoms", "/read-prescription", "/first-aid"],
  "/read-prescription": ["/medicines", "/lab-results", "/visit-plan"],
  "/symptoms": ["/conditions", "/questions", "/get-help"], "/conditions": ["/symptoms", "/medicines", "/questions"], "/first-aid": ["/get-help", "/symptoms", "/medicines"], "/medicines": ["/lab-results", "/questions", "/visit-plan"], "/health-calculators": ["/lab-results", "/questions", "/visit-plan"], "/lab-results": ["/health-calculators", "/visit-plan", "/questions"],
  "/vaccines": ["/outbreaks", "/questions", "/visit-plan"], "/outbreaks": ["/news", "/vaccines", "/symptoms"], "/visit-plan": ["/medicines", "/lab-results", "/symptoms"], "/wellbeing": ["/questions", "/visit-plan", "/get-help"], "/get-help": ["/first-aid", "/symptoms", "/wellbeing"], "/how-we-write": ["/questions", "/news", "/symptoms"],
};
/** The three pages a reader most often needs after this one. */
export function Next({ path }: { path: string }) {
  const list = (AFTER[path] ?? AFTER[`/${path.split("/")[1]}`] ?? ["/symptoms", "/questions", "/first-aid"]).map((to) => HEALTH_PAGES.find((p) => p.to === to)!);
  return (
    <nav aria-label="Go on to" className="site-frame border-t hx-line">
      <ul className={cn(wrap, "grid divide-foreground/10 max-md:divide-y md:grid-cols-3 md:divide-x")}>{list.map((p, i) => <li key={p.to}><Link to={p.to} className={cn("group flex h-full items-center justify-between gap-4 py-5 md:py-7 md:pr-7", i > 0 && "md:pl-7")}><span><span className="block font-bold group-hover:text-primary">{p.name[0]}</span><span className="mt-0.5 block text-[0.9375rem] leading-snug text-foreground/65">{p.short[0]}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1" aria-hidden /></Link></li>)}</ul>
    </nav>
  );
}

/** The frame of a health page: where you are, the title, the short answer or the page's main tool, then the page itself. */
export default function HealthShell({ path, title, lead, about, meta, crumb, here, contact = true, hero, side, children }: { path: string; title: string; lead?: ReactNode; about?: string; meta?: { title: string; description: string }; crumb?: { to: string; label: string }; here?: string; contact?: boolean; hero?: ReactNode; side?: ReactNode; children?: ReactNode }) {
  const head = meta ?? PAGE_META[path], pageTitle = head?.title, description = head?.description;
  useEffect(() => { if (pageTitle) updateMetaTags({ title: pageTitle, description: description ?? "", url: `${SITE_URL}${path}`, type: "website" }); }, [pageTitle, description, path]);
  const link = "text-[#7fe3d3] hover:underline", name = here ?? HEALTH_PAGES.find((p) => p.to === path)?.name[0];
  return (
    <div className="site-health">
      <header className={cn(wrap, "pt-3 sm:pt-5")}>
        <div className={cn("site-ink rounded-3xl px-6 pb-7 pt-5 sm:px-9 sm:pb-9 sm:pt-6", side && "grid items-end gap-x-12 gap-y-7 lg:grid-cols-[1fr_21rem]")}>
          <div className="min-w-0">
            <nav aria-label="You are here" className="mb-5 flex flex-wrap gap-x-2 text-[0.875rem] text-white/80"><Link to="/health" className={link}>Health</Link><span aria-hidden>/</span>{crumb && <><Link to={crumb.to} className={link}>{crumb.label}</Link><span aria-hidden>/</span></>}<span>{name}</span></nav>
            <h1 className="hx max-w-4xl text-[2rem] leading-[1.08] sm:text-[2.75rem]">{title}</h1>
            {lead && <p className="mt-3 max-w-3xl text-[1.0625rem] leading-relaxed text-white/80 sm:text-[1.125rem]">{lead}</p>}
            {hero && <div className="mt-6">{hero}</div>}
          </div>
          {side}
        </div>
      </header>
      {children}
      {contact && <ContactBox about={about ?? title.toLowerCase()} wide />}
      <Next path={path} />
    </div>
  );
}
