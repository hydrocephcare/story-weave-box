import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, Menu, X } from "lucide-react";
import { HEALTH_PAGES } from "@/health/pages.js";
import { whatsapp } from "@/health/contact.js";
import { MAIN } from "@/lib/hosts.js";
import { cn } from "@/lib/utils";

const MAIN_LINKS = [["/symptom-checker", "Symptoms"], ["/questions", "Questions"], ["/medicines", "Medicines"], ["/news", "News"]] as const;
const TOOLS = ["/first-aid", "/lab-results", "/health-calculators", "/outbreaks", "/vaccines", "/wellbeing", "/visit-plan"].map((to) => HEALTH_PAGES.find((p) => p.to === to)!);
export const studySite = `${MAIN}/`;

function Mark() {
  return <Link to="/health" className="flex shrink-0 items-center gap-2.5" aria-label="OmpathStudy Health"><img src="/brand/mark-light.png" alt="" width="40" height="40" className="h-9 w-auto dark:hidden" /><img src="/brand/mark-dark.png" alt="" width="40" height="40" className="hidden h-9 w-auto dark:block" /><span className="brand-word text-[1.35rem] leading-none text-[#0b2a5b] dark:text-white">Ompath<span className="text-[#0f8f82] dark:text-[#5eead4]">Health</span></span></Link>;
}

/** The top of the health site: four places to go, the tools, and emergency help always in reach. */
export function HealthHeader() {
  const { pathname } = useLocation();
  const [tools, setTools] = useState(false), [menu, setMenu] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { setTools(false); setMenu(false); }, [pathname]);
  useEffect(() => {
    if (!tools && !menu) return;
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setTools(false); }, esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setTools(false); setMenu(false); } };
    document.addEventListener("mousedown", out); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", out); document.removeEventListener("keydown", esc); };
  }, [tools, menu]);
  const at = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  const item = (on: boolean) => cn("rounded-full px-4 py-2.5 text-[1.0625rem] font-semibold transition-colors", on ? "text-primary" : "text-foreground/75 hover:text-foreground");
  return (
    <header className="site-frame sticky top-0 z-40 bg-background/90 backdrop-blur-lg">
      <div className="mx-auto flex h-[4.75rem] w-full max-w-[1280px] items-center gap-4 px-6 sm:px-10">
        <Mark />
        <nav aria-label="Health" className="ml-6 hidden items-center lg:flex">
          {MAIN_LINKS.map(([to, l]) => <Link key={to} to={to} aria-current={at(to) ? "page" : undefined} className={item(at(to))}>{l}</Link>)}
          <div ref={box} className="relative">
            <button type="button" aria-expanded={tools} onClick={() => setTools((o) => !o)} className={cn(item(TOOLS.some((t) => at(t.to))), "inline-flex items-center gap-1")}>Tools<ChevronDown className={cn("h-4 w-4 transition-transform", tools && "rotate-180")} aria-hidden /></button>
            {tools && <ul className="absolute left-0 top-full mt-3 grid w-[40rem] grid-cols-2 gap-1 rounded-3xl bg-popover p-4 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.3)]">{TOOLS.map((t) => <li key={t.to}><Link to={t.to} className="block rounded-2xl px-4 py-3.5 hover:bg-muted"><span className="block text-lg font-semibold">{t.name[0]}</span><span className="mt-0.5 block text-[0.9375rem] leading-snug text-muted-foreground">{t.short[0]}</span></Link></li>)}</ul>}
          </div>
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-5">
          <a href={studySite} className="hidden text-[1.0625rem] font-semibold text-foreground/75 hover:text-foreground md:block">For students</a>
          <Link to="/get-help" className="inline-flex h-11 items-center rounded-full bg-[#c0322b] px-5 text-base font-bold text-white transition-colors hover:bg-[#a32620]">Emergency</Link>
          <button type="button" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu((o) => !o)} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full lg:hidden">{menu ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}</button>
        </div>
      </div>
      {menu && (
        <nav aria-label="Health menu" className="fixed inset-x-0 top-[4.75rem] h-[calc(100dvh-4.75rem)] overflow-y-auto bg-background px-6 pb-16 pt-4 lg:hidden">
          <ul>{MAIN_LINKS.map(([to, l]) => <li key={to}><Link to={to} className="hx block py-3 text-[2rem] leading-tight">{l}</Link></li>)}</ul>
          <ul className="mt-6 border-t hx-line pt-5">{TOOLS.map((t) => <li key={t.to}><Link to={t.to} className="block py-3 text-xl font-semibold">{t.name[0]}</Link></li>)}</ul>
          <a href={studySite} className="mt-6 block border-t hx-line pt-6 text-xl font-semibold text-primary">OmpathStudy for students</a>
        </nav>
      )}
    </header>
  );
}

/** The foot of the health site. The notice that nothing here replaces a health worker stands on every page. */
export function HealthFooter() {
  const col = "space-y-3.5 text-[1.0625rem]", head = "text-base text-white/55", link = "text-white/85 hover:text-white hover:underline underline-offset-4";
  return (
    <footer className="site-frame bg-[hsl(var(--ink))] text-white dark:bg-[hsl(195_45%_7%)]">
      <div className="mx-auto w-full max-w-[1280px] px-6 pb-28 pt-16 sm:px-10 sm:pb-14 sm:pt-24">
        <p className="hx max-w-4xl text-[1.7rem] leading-[1.25] sm:text-[2.5rem] sm:leading-[1.2]">This site is for information. It does not replace a doctor or health worker who knows you.</p>
        <div className="mt-14 grid grid-cols-2 gap-x-8 gap-y-12 md:grid-cols-4">
          <div className={col}><p className={head}>Health</p>{MAIN_LINKS.map(([to, l]) => <p key={to}><Link to={to} className={link}>{l}</Link></p>)}<p><Link to="/get-help" className={link}>Get help</Link></p></div>
          <div className={col}><p className={head}>Tools</p>{TOOLS.map((t) => <p key={t.to}><Link to={t.to} className={link}>{t.name[0]}</Link></p>)}</div>
          <div className={col}><p className={head}>OmpathStudy</p><p><a href={studySite} className={link}>Study medicine</a></p><p><Link to="/topics" className={link}>Topics A to Z</Link></p><p><Link to="/courses" className={link}>Other courses</Link></p><p><Link to="/about-us" className={link}>About us</Link></p></div>
          <div className={col}><p className={head}>Trust</p><p><Link to="/how-we-write" className={link}>How we write and check</Link></p><p><a href={whatsapp("Hello, I am writing from OmpathStudy Health.")} target="_blank" rel="noopener noreferrer" className={link}>Write to us</a></p><p><Link to="/privacy" className={link}>Privacy and terms</Link></p><p><Link to="/maswali" lang="sw" className={link}>Kiswahili</Link></p></div>
        </div>
        <p className="mt-16 text-[0.9375rem] text-white/55">{"\u00a9"} {new Date().getFullYear()} OmpathStudy</p>
      </div>
    </footer>
  );
}
