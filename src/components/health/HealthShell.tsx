import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import ContactBox from "@/components/health/ContactBox";
import { setLang, useLang, useSay } from "@/health/lang";
import { HEALTH_PAGES } from "@/health/pages.js";
import { PAGE_META } from "@/lib/pageMeta";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { cn } from "@/lib/utils";

export function LangSwitch({ className }: { className?: string }) {
  const lang = useLang();
  return (
    <div role="group" aria-label="Language / Lugha" className={cn("inline-flex shrink-0 rounded-full bg-muted p-1", className)}>
      {([["en", "English"], ["sw", "Kiswahili"]] as const).map(([k, l]) => <button key={k} type="button" lang={k} aria-pressed={lang === k} onClick={() => setLang(k)} className={cn("h-9 rounded-full px-4 text-[0.9375rem] font-bold", lang === k ? "bg-[hsl(var(--ink))] text-white dark:bg-primary dark:text-primary-foreground" : "text-foreground/70 hover:text-foreground")}>{l}</button>)}
    </div>
  );
}

/** The frame of every health page: where you are, the language, the title, the page, someone to talk to and the other health pages. */
export default function HealthShell({ path, title, lead, about, meta, crumb, contact = true, children }: { path: string; title: readonly string[]; lead: readonly string[]; about?: string; meta?: { title: string; description: string }; crumb?: { to: string; label: readonly string[] }; contact?: boolean; children: ReactNode }) {
  const say = useSay(), lang = useLang();
  const head = meta ?? PAGE_META[path];
  const pageTitle = head?.title, description = head?.description;
  useEffect(() => { if (pageTitle) updateMetaTags({ title: pageTitle, description: description ?? "", url: `${SITE_URL}${path}`, type: "website" }); }, [pageTitle, description, path]);
  const others = HEALTH_PAGES.filter((p) => p.to !== path && p.to !== "/health").slice(0, 10);
  return (
    <div lang={lang} className="mx-auto max-w-6xl px-5 pb-14 pt-6 sm:pt-9">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-base text-muted-foreground"><Link to="/health" className="hover:text-primary">{say(["Health", "Afya"])}</Link>{crumb && <><ChevronRight className="h-4 w-4 shrink-0" aria-hidden /><Link to={crumb.to} className="truncate font-bold text-primary hover:underline">{say(crumb.label)}</Link></>}</nav>
        <LangSwitch />
      </div>
      <h1 className="mt-4 max-w-4xl text-balance font-serif text-[2.1rem] font-bold leading-[1.12] sm:text-[3.1rem]">{say(title)}</h1>
      <p className="mt-3 max-w-3xl text-[1.15rem] leading-relaxed text-foreground/80 sm:text-[1.25rem]">{say(lead)}</p>
      <div className="mt-8">{children}</div>
      <p className="mt-12 border-l-[3px] border-primary pl-4 text-base leading-relaxed text-muted-foreground">{say(["This page is for information. It does not replace a doctor or health worker. In an emergency call 999 or 112, or go to the nearest hospital.", "Ukurasa huu ni wa maelezo tu. Haubadilishi daktari au mhudumu wa afya. Kwa dharura piga 999 au 112, au nenda hospitali iliyo karibu."])}</p>
      {contact && <ContactBox about={about ?? title[0].toLowerCase()} className="mt-10" />}
      <nav aria-label={say(["More for your health", "Zaidi kuhusu afya yako"])} className="mt-14">
        <h2 className="border-t-2 border-foreground pt-3 font-serif text-2xl font-bold">{say(["More for your health", "Zaidi kuhusu afya yako"])}</h2>
        <ul className="mt-2 gap-x-10 sm:columns-2">{others.map((p) => <li key={p.to} className="break-inside-avoid border-b border-border"><Link to={p.to} className="group flex items-center justify-between gap-4 py-3.5"><span><span className="block text-lg font-bold leading-snug group-hover:text-primary">{say(p.name)}</span><span className="block text-base text-muted-foreground">{say(p.short)}</span></span><ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden /></Link></li>)}</ul>
      </nav>
    </div>
  );
}
/** A heading inside a health page. */
export const H2 = ({ children, id, className }: { children: ReactNode; id?: string; className?: string }) => <h2 id={id} className={cn("mt-12 scroll-mt-24 font-serif text-[1.65rem] font-bold leading-tight sm:text-[2rem]", className)}>{children}</h2>;
