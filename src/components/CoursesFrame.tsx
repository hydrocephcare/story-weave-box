import { Link, useLocation } from "react-router-dom";
import { MAIN } from "@/lib/hosts.js";
import { SECTIONS } from "@/lib/sections";
import { cn } from "@/lib/utils";

const COURSES = SECTIONS.filter((s) => s.slug !== "dental"), wrap = "mx-auto w-full max-w-[1280px] px-6 sm:px-10";
const SHORT: Record<string, string> = { social: "Social and Law", science: "Science" };

export function CoursesHeader() {
  const { pathname } = useLocation();
  return (
    <header className="site-frame sticky top-0 z-40 bg-background/90 backdrop-blur-lg">
      <div className={cn(wrap, "flex h-[4.75rem] items-center gap-6")}>
        <Link to="/courses" className="flex shrink-0 items-center gap-2.5" aria-label="OmpathStudy Courses"><img src="/brand/mark-light.png" alt="" width="40" height="40" className="h-9 w-auto dark:hidden" /><img src="/brand/mark-dark.png" alt="" width="40" height="40" className="hidden h-9 w-auto dark:block" /><span className="brand-word text-[1.35rem] leading-none text-[#0b2a5b] dark:text-white">Ompath<span className="text-[#0f8f82] dark:text-[#5eead4]">Courses</span></span></Link>
        <a href={`${MAIN}/`} className="ml-auto shrink-0 text-base font-semibold text-foreground/75 hover:text-foreground sm:text-[1.0625rem]">Medicine</a>
      </div>
      <nav aria-label="Courses" className={cn(wrap, "flex gap-7 overflow-x-auto border-b hx-line [scrollbar-width:none]")}>{COURSES.map((s) => { const on = pathname === `/${s.slug}` || pathname.startsWith(`/${s.slug}/`); return <Link key={s.slug} to={`/${s.slug}`} aria-current={on ? "page" : undefined} className={cn("-mb-px shrink-0 whitespace-nowrap border-b-[3px] pb-3 pt-1 text-[1.0625rem] font-semibold", on ? "border-primary text-primary" : "border-transparent text-foreground/70 hover:text-foreground")}>{SHORT[s.slug] ?? s.name}</Link>; })}</nav>
    </header>
  );
}

export function CoursesFooter() {
  const link = "text-[1.0625rem] text-foreground/70 hover:text-primary";
  return (
    <footer className="site-frame border-t hx-line"><div className={cn(wrap, "flex flex-wrap items-center gap-x-9 gap-y-4 pb-28 pt-10 sm:pb-10")}>
      <p className="mr-auto text-[1.0625rem] text-foreground/70">{"\u00a9"} {new Date().getFullYear()} OmpathStudy</p>
      <a href={`${MAIN}/`} className={link}>Study medicine</a><Link to="/health" className={link}>Health</Link><Link to="/contact" className={link}>Contact</Link><Link to="/privacy" className={link}>Privacy and terms</Link>
    </div></footer>
  );
}
