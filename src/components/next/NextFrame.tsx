import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Bookmark, Menu, Plus, Search, X } from "lucide-react";
import { studySite } from "@/components/health/HealthFrame";
import { MAIN } from "@/lib/hosts.js";
import { KINDS } from "@/next/rules.js";
import { useMe } from "@/next/data";
import { cn } from "@/lib/utils";

const LINKS = [["/opportunities/conferences", "Events"], ["/opportunities/scholarships", "Scholarships"], ["/opportunities/jobs", "Jobs"], ["/health-days", "Health days"], ["/health-groups", "Groups"]] as const;
export const wrap = "mx-auto w-full max-w-[1240px] px-5 sm:px-8";
const Mark = () => <Link to="/pulse" className="flex shrink-0 items-center gap-2.5" aria-label="OmpathPulse"><img src="/brand/mark-light.png" alt="" width="40" height="40" className="h-8 w-auto dark:hidden" /><img src="/brand/mark-dark.png" alt="" width="40" height="40" className="hidden h-8 w-auto dark:block" /><span className="brand-word text-[1.2rem] leading-none text-[#0b2a5b] dark:text-white">Ompath<span className="text-[#b45309] dark:text-[hsl(var(--highlight))]">Pulse</span></span></Link>;

export function NextHeader() {
  const { pathname } = useLocation(), { saved } = useMe(), [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [pathname]);
  const savedLink = <Link to="/opportunities/mine" className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[0.9375rem] font-semibold hover:bg-foreground/[0.06]"><Bookmark className={cn("h-[1.125rem] w-[1.125rem]", saved.length > 0 && "fill-current")} aria-hidden />{saved.length > 0 && <span className="tabular-nums">{saved.length}</span>}<span className="sr-only">saved</span></Link>;
  return (
    <header className="site-frame sticky top-0 z-40 border-b hx-line bg-background">
      <div className={cn(wrap, "flex h-16 items-center gap-2")}>
        <Mark />
        <nav aria-label="OmpathPulse" className="ml-8 hidden items-center gap-1 lg:flex">{LINKS.map(([to, l]) => <Link key={to} to={to} aria-current={pathname === to ? "page" : undefined} className={cn("rounded-full px-3.5 py-2 text-[0.9375rem] font-semibold", pathname === to ? "bg-foreground text-background" : "text-foreground/80 hover:bg-foreground/[0.06]")}>{l}</Link>)}</nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-3">
          <a href={studySite} className="hidden px-2 text-[0.9375rem] font-semibold text-foreground/80 hover:text-primary xl:block">Study</a>
          <a href={`${MAIN}/search`} aria-label="Search everything" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground/80 hover:bg-foreground/[0.06] hover:text-primary"><Search className="h-5 w-5" aria-hidden /></a>
          {savedLink}
          <Link to="/add-opportunity" className="hidden h-10 items-center gap-1.5 rounded-full bg-[hsl(var(--highlight))] px-4 text-[0.9375rem] font-bold text-slate-900 hover:brightness-105 sm:inline-flex"><Plus className="h-4 w-4" aria-hidden />Add one</Link>
          <button type="button" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu((o) => !o)} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full lg:hidden">{menu ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}</button>
        </div>
      </div>
      {menu && <nav aria-label="Menu" className="fixed inset-x-0 top-16 h-[calc(100dvh-4rem)] overflow-y-auto bg-background px-5 pb-16 pt-3 lg:hidden">
        <ul>{[["/pulse", "Everything open now"], ...LINKS, ["/add-opportunity", "Add an opportunity"]].map(([to, l]) => <li key={to}><Link to={to} className="hx block border-b hx-line py-3.5 text-[1.25rem] leading-tight">{l}</Link></li>)}</ul>
        <a href={studySite} className="mt-5 block text-[1.0625rem] font-bold text-primary">OmpathStudy, notes and questions</a>
      </nav>}
    </header>
  );
}

export function NextFooter() {
  const link = "text-white/75 hover:text-white hover:underline underline-offset-4", head = "pb-1 font-bold text-white", col = "space-y-2 text-[0.9375rem]";
  return (
    <footer className="site-frame bg-[hsl(var(--ink))] text-white">
      <div className={cn(wrap, "pb-28 pt-10 sm:pb-10 sm:pt-12")}>
        <p className="max-w-3xl text-base leading-relaxed text-white/80">Applying is always done on the organiser's own page. Never pay anyone who promises you a place.</p>
        <div className="mt-9 grid grid-cols-2 gap-x-8 gap-y-9 md:grid-cols-4">
          <div className={col}><p className={head}>Find</p>{KINDS.slice(0, 5).map((k) => <p key={k.id}><Link to={`/opportunities/${k.slug}`} className={link}>{k.many}</Link></p>)}</div>
          <div className={col}><p className={head}>More</p>{KINDS.slice(5).map((k) => <p key={k.id}><Link to={`/opportunities/${k.slug}`} className={link}>{k.many}</Link></p>)}</div>
          <div className={col}><p className={head}>Take part</p><p><Link to="/health-days" className={link}>World health days</Link></p><p><Link to="/health-groups" className={link}>Groups to join</Link></p><p><Link to="/add-opportunity" className={link}>Add an opportunity</Link></p></div>
          <div className={col}><p className={head}>Ompath</p><p><a href={studySite} className={link}>OmpathStudy</a></p><p><Link to="/health" className={link}>OmpathHealth</Link></p><p><Link to="/courses" className={link}>OmpathAcademy</Link></p><p><Link to="/news" className={link}>Health news</Link></p><p><Link to="/privacy" className={link}>Privacy and terms</Link></p></div>
        </div>
        <p className="mt-10 text-[0.875rem] text-white/55">{"\u00a9"} {new Date().getFullYear()} OmpathStudy</p>
      </div>
    </footer>
  );
}
