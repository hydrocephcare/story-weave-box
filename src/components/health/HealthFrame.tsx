import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, Menu, Search, X } from "lucide-react";
import { HEALTH_PAGES } from "@/health/pages.js";
import { whatsapp } from "@/health/contact.js";
import { MAIN } from "@/lib/hosts.js";
import { signInAt, useMember } from "@/lib/member";
import { cn } from "@/lib/utils";

const MAIN_LINKS = [["/symptoms", "Symptoms"], ["/conditions", "Conditions"], ["/medicines", "Medicines"], ["/ask-a-doctor", "Ask a doctor"], ["/questions", "Questions"], ["/news", "News"]] as const;
const TOOLS = ["/read-prescription", "/first-aid", "/lab-results", "/health-calculators", "/outbreaks", "/vaccines", "/wellbeing", "/visit-plan"].map((to) => HEALTH_PAGES.find((p) => p.to === to)!);
export const studySite = `${MAIN}/`;

/** The same account on every OmpathStudy address. */
function SignIn({ className }: { className: string }) {
  const member = useMember(), { pathname, search } = useLocation(), to = member ? `${MAIN}/account` : signInAt(pathname + search);
  const text = member ? (member === "You" ? "Account" : member) : "Sign in";
  return to.startsWith("http") ? <a href={to} className={className}>{text}</a> : <Link to={to} className={className}>{text}</Link>;
}

function Mark() {
  return <Link to="/health" className="flex shrink-0 items-center gap-2 sm:gap-2.5" aria-label="OmpathHealth"><img src="/brand/mark-light.png" alt="" width="40" height="40" className="h-8 w-auto dark:hidden" /><img src="/brand/mark-dark.png" alt="" width="40" height="40" className="hidden h-8 w-auto dark:block" /><span className="brand-word text-[1.05rem] leading-none sm:text-[1.2rem] text-[#0b2a5b] dark:text-white">Ompath<span className="text-[#0f8f82] dark:text-[#5eead4]">Health</span></span></Link>;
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
  const item = (on: boolean) => cn("relative flex h-16 items-center whitespace-nowrap px-2.5 xl:px-3.5 text-[0.9375rem] font-semibold transition-colors after:absolute after:inset-x-2.5 xl:after:inset-x-3.5 after:bottom-0 after:h-[3px] after:rounded-t", on ? "text-primary after:bg-primary" : "text-foreground/80 hover:text-primary");
  return (
    <header className="site-frame sticky top-0 z-40 border-b hx-line bg-background">
      <div className="mx-auto flex h-16 w-full max-w-[1180px] items-center gap-2 px-4 sm:gap-3 sm:px-8">
        <Mark />
        <nav aria-label="Health" className="ml-4 hidden items-center lg:flex">
          {MAIN_LINKS.map(([to, l]) => <Link key={to} to={to} aria-current={at(to) ? "page" : undefined} className={item(at(to))}>{l}</Link>)}
          <div ref={box} className="relative">
            <button type="button" aria-expanded={tools} onClick={() => setTools((o) => !o)} className={cn(item(TOOLS.some((t) => at(t.to))), "gap-1")}>Tools<ChevronDown className={cn("h-4 w-4 transition-transform", tools && "rotate-180")} aria-hidden /></button>
            {tools && <ul className="absolute left-0 top-full mt-px grid w-[36rem] grid-cols-2 gap-1 rounded-b-xl border hx-line bg-popover p-3 shadow-[0_24px_50px_-20px_rgb(0_0_0/0.3)]">{TOOLS.map((t) => <li key={t.to}><Link to={t.to} className="block rounded-lg px-3.5 py-2.5 hover:bg-muted"><span className="block text-base font-semibold">{t.name[0]}</span><span className="block text-[0.875rem] leading-snug text-muted-foreground">{t.short[0]}</span></Link></li>)}</ul>}
          </div>
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-3">
          <a href={`${MAIN}/search`} aria-label="Search everything" className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-foreground/80 sm:w-11 hover:bg-foreground/[0.06] hover:text-primary"><Search className="h-5 w-5" aria-hidden /></a>
          <SignIn className="whitespace-nowrap text-[0.9375rem] font-semibold text-foreground/80 hover:text-primary max-sm:hidden" />
          <a href={studySite} className="hidden whitespace-nowrap text-[0.9375rem] font-semibold text-foreground/80 hover:text-primary md:block lg:hidden">For students</a>
          <Link to="/get-help" className="inline-flex h-9 shrink-0 items-center rounded-lg bg-[#b3261e] px-2.5 text-[0.875rem] sm:px-3.5 sm:text-[0.9375rem] font-bold text-white transition-colors hover:bg-[#8c1d18]">Emergency</Link>
          <button type="button" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu((o) => !o)} className="-mr-2 flex h-11 w-10 shrink-0 items-center sm:w-11 justify-center rounded-full lg:hidden">{menu ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}</button>
        </div>
      </div>
      {menu && (
        <nav aria-label="Health menu" className="fixed inset-x-0 top-16 h-[calc(100dvh-4rem)] overflow-y-auto bg-background px-5 pb-16 pt-3 lg:hidden">
          <ul>{MAIN_LINKS.map(([to, l]) => <li key={to}><Link to={to} className="hx block border-b hx-line py-3.5 text-[1.25rem] leading-tight">{l}</Link></li>)}</ul>
          <ul className="mt-4">{TOOLS.map((t) => <li key={t.to}><Link to={t.to} className="block py-2.5 text-[1.0625rem] font-medium">{t.name[0]}</Link></li>)}</ul>
          <SignIn className="mt-4 block border-t hx-line pt-5 text-[1.0625rem] font-bold text-primary sm:hidden" />
          <a href={studySite} className="mt-4 block border-t hx-line pt-5 text-[1.0625rem] font-bold text-primary">OmpathStudy for students</a>
        </nav>
      )}
    </header>
  );
}

/** The foot of the health site. The notice that nothing here replaces a health worker stands on every page. */
export function HealthFooter() {
  const col = "space-y-2 text-[0.9375rem]", head = "pb-1 font-bold text-white", link = "text-white/75 hover:text-white hover:underline underline-offset-4";
  return (
    <footer className="site-frame bg-[hsl(var(--ink))] text-white dark:bg-[hsl(195_45%_7%)]">
      <div className="mx-auto w-full max-w-[1180px] px-5 pb-28 pt-10 sm:px-8 sm:pb-10 sm:pt-12">
        <p className="max-w-3xl text-base leading-relaxed text-white/80">This site is for information. It does not replace a doctor or health worker who knows you.</p>
        <div className="mt-9 grid grid-cols-2 gap-x-8 gap-y-9 md:grid-cols-4">
          <div className={col}><p className={head}>Health</p>{MAIN_LINKS.map(([to, l]) => <p key={to}><Link to={to} className={link}>{l}</Link></p>)}<p><Link to="/get-help" className={link}>Get help</Link></p></div>
          <div className={col}><p className={head}>Tools</p>{TOOLS.map((t) => <p key={t.to}><Link to={t.to} className={link}>{t.name[0]}</Link></p>)}</div>
          <div className={col}><p className={head}>OmpathStudy</p><p><a href={studySite} className={link}>Study medicine</a></p><p><Link to="/topics" className={link}>Topics A to Z</Link></p><p><Link to="/pulse" className={link}>Opportunities</Link></p><p><Link to="/courses" className={link}>Other courses</Link></p><p><Link to="/about-us" className={link}>About us</Link></p></div>
          <div className={col}><p className={head}>Trust</p><p><Link to="/how-we-write" className={link}>How we write and check</Link></p><p><a href={whatsapp("Hello, I am writing from OmpathStudy Health.")} target="_blank" rel="noopener noreferrer" className={link}>Write to us</a></p><p><Link to="/privacy" className={link}>Privacy and terms</Link></p><p><Link to="/maswali" lang="sw" className={link}>Kiswahili</Link></p></div>
        </div>
        <p className="mt-10 text-[0.875rem] text-white/55">{"\u00a9"} {new Date().getFullYear()} OmpathStudy</p>
      </div>
    </footer>
  );
}
