import { Link, useLocation } from "react-router-dom";
import { Search } from "lucide-react";
import { MAIN } from "@/lib/hosts.js";
import { SECTIONS } from "@/lib/sections";
import { cn } from "@/lib/utils";

const COURSES = SECTIONS.filter((s) => s.slug !== "dental"), wrap = "mx-auto w-full max-w-[1180px] px-6 sm:px-6";
const SHORT: Record<string, string> = { social: "Social and Law", science: "Science" };

export function CoursesHeader() {
  const { pathname } = useLocation();
  return (
    <header className="site-frame sticky top-0 z-40 bg-background/90 backdrop-blur-lg">
      <div className={cn(wrap, "flex h-14 items-center gap-6")}>
        <Link to="/courses" className="flex shrink-0 items-center gap-2.5" aria-label="OmpathAcademy"><img src="/brand/mark-light.png" alt="" width="40" height="40" className="h-9 w-auto dark:hidden" /><img src="/brand/mark-dark.png" alt="" width="40" height="40" className="hidden h-9 w-auto dark:block" /><span className="brand-word text-[1.1rem] leading-none text-[#0b2a5b] dark:text-white">Ompath<span className="text-[#0f8f82] dark:text-[#5eead4]">Academy</span></span></Link>
        <a href={`${MAIN}/`} className="ml-auto hidden shrink-0 text-base sm:block font-semibold text-foreground/75 hover:text-foreground sm:text-[1.0625rem]">Health courses</a>
        <a href={`${MAIN}/search`} aria-label="Search everything" className="flex h-11 w-11 shrink-0 items-center max-sm:-mr-2 max-sm:ml-auto justify-center rounded-full text-foreground/80 hover:bg-foreground/[0.06] hover:text-primary"><Search className="h-5 w-5" aria-hidden /></a>
      </div>
      <nav aria-label="Courses" className={cn(wrap, "flex gap-5 overflow-x-auto border-b hx-line [scrollbar-width:none]")}>{COURSES.map((s) => { const on = pathname === `/${s.slug}` || pathname.startsWith(`/${s.slug}/`); return <Link key={s.slug} to={`/${s.slug}`} aria-current={on ? "page" : undefined} className={cn("-mb-px shrink-0 whitespace-nowrap border-b-[3px] pb-3 pt-1 text-[1.0625rem] font-semibold", on ? "border-primary text-primary" : "border-transparent text-foreground/70 hover:text-foreground")}>{SHORT[s.slug] ?? s.name}</Link>; })}<a href={`${MAIN}/`} className="-mb-px shrink-0 whitespace-nowrap border-b-[3px] border-transparent pb-3 pt-1 text-[1.0625rem] font-semibold text-foreground/70 hover:text-foreground sm:hidden">Health courses</a></nav>
    </header>
  );
}

export function CoursesFooter() {
  const link = "text-[1.0625rem] text-foreground/70 hover:text-primary";
  return (
    <footer className="site-frame border-t hx-line"><div className={cn(wrap, "flex flex-wrap items-center gap-x-6 gap-y-4 pb-14 pt-6 sm:pb-6")}>
      <p className="mr-auto text-[1.0625rem] text-foreground/70">{"\u00a9"} {new Date().getFullYear()} OmpathStudy</p>
      <a href={`${MAIN}/`} className={link}>Health courses</a><Link to="/health" className={link}>Health</Link><Link to="/pulse" className={link}>Opportunities</Link><Link to="/contact" className={link}>Contact</Link><Link to="/privacy" className={link}>Privacy and terms</Link>
    </div></footer>
  );
}
