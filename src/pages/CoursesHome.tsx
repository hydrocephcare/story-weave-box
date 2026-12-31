import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Search } from "lucide-react";
import { CATEGORY_LIST, PAPER_INDEX } from "@/lib/dentalPapers";
import { HEALTH_COURSES } from "@/lib/courses.js";
import { MAIN } from "@/lib/hosts.js";
import { PAGE_META } from "@/lib/pageMeta";
import { SECTIONS, sectionOfCategory } from "@/lib/sections";
import { SITE_URL, updateMetaTags } from "@/lib/seo";

/** The course sections that are not medicine or dentistry. */
export const COURSES = SECTIONS.filter((s) => s.slug !== "dental");
const UNITS = CATEGORY_LIST.flatMap((c) => c.units.map((u) => ({ ...u, course: sectionOfCategory(c.slug) }))).filter((u) => u.course.slug !== "dental");

/** The front of the courses site: find a unit, or choose a course. */
export default function CoursesHome() {
  const [q, setQ] = useState(""), t = q.trim().toLowerCase();
  const hits = useMemo(() => (t.length < 2 ? [] : UNITS.filter((u) => u.title.toLowerCase().includes(t)).slice(0, 7)), [t]);
  const count = (slug: string) => PAPER_INDEX.filter((p) => p.section === slug).length, all = COURSES.reduce((n, s) => n + count(s.slug), 0);
  useEffect(() => { updateMetaTags({ ...PAGE_META["/courses"], url: `${SITE_URL}/courses`, type: "website" }); }, []);
  const wrap = "mx-auto w-full max-w-[1180px] px-6 sm:px-6";
  return (
    <div>
      <header className="hx-soft"><div className={`${wrap} pb-8 pt-9 sm:pb-14 sm:pt-14`}>
        <h1 className="hx max-w-5xl text-[1.6rem] leading-[1.04] sm:text-[2.1rem] sm:leading-[1]">Past papers with answers, for your course</h1>
        <p className="mt-6 text-[1.0625rem] text-foreground/70 sm:text-lg">{all.toLocaleString("en-GB")} papers to read and practise.</p>
        <div className="relative mt-6 max-w-3xl"><label className="flex h-12 items-center gap-4 rounded-lg bg-background px-5 shadow-[0_24px_60px_-24px_rgb(6_40_38/0.35)] focus-within:ring-2 focus-within:ring-primary sm:h-12 sm:px-6"><Search className="h-7 w-7 shrink-0 text-primary" aria-hidden /><span className="sr-only">Find a unit</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type the name of a unit" className="h-full min-w-0 flex-1 bg-transparent text-[1.0625rem] outline-none placeholder:text-foreground/50 sm:text-lg" /></label>
          {t.length > 1 && <ul className="absolute inset-x-0 top-full z-20 mt-3 overflow-hidden rounded-xl bg-popover py-3 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.35)]">{hits.map((u) => <li key={u.course.slug + u.slug}><Link to={`/${u.course.slug}/units/${u.slug}`} className="flex items-baseline justify-between gap-5 px-5 py-3.5 text-base font-semibold hover:bg-muted">{u.title}<span className="shrink-0 text-base font-normal text-muted-foreground">{u.course.name}</span></Link></li>)}{!hits.length && <li className="px-5 py-4 text-base text-muted-foreground">No unit has that name.</li>}</ul>}</div>
      </div></header>
      <ul className={`${wrap} py-5 sm:py-9`}>{COURSES.map((s) => <li key={s.slug} className="border-b hx-line last:border-b-0"><Link to={`/${s.slug}`} className="group grid items-center gap-x-8 gap-y-3 py-6 sm:py-9 lg:grid-cols-[1.1fr_1fr_auto]"><h2 className="hx text-[1.35rem] leading-[1.08] group-hover:text-primary sm:text-[1.75rem]">{s.name}</h2><p className="text-base leading-relaxed text-foreground/65">{s.blurb}</p><span className="inline-flex items-center gap-3 text-base font-bold text-primary">{count(s.slug)} papers<ArrowRight className="h-6 w-6 transition-transform group-hover:translate-x-2" aria-hidden /></span></Link></li>)}</ul>
      <section className={`${wrap} pb-10`}><div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-primary/[0.08] p-6 sm:p-8"><div className="max-w-2xl"><h2 className="text-xl font-bold">Have papers from your course?</h2><p className="mt-1 text-base leading-relaxed text-foreground/75">Add them as photos, PDF or Word, from any university. Three accepted papers give you 14 days of Premium.</p></div><a href={`${MAIN}/contribute`} className="inline-flex h-12 items-center gap-2.5 rounded-xl bg-primary px-5 text-base font-bold text-primary-foreground">Add papers<ArrowRight className="h-5 w-5" aria-hidden /></a></div></section>
      <section className="bg-[hsl(var(--ink))] text-white"><div className={`${wrap} flex flex-wrap items-end justify-between gap-5 py-8 sm:py-12`}><div className="max-w-2xl"><h2 className="hx text-[1.35rem] leading-[1.1] sm:text-[1.75rem]">Studying a health course?</h2><p className="mt-3 text-base leading-relaxed text-white/75">{["Medicine", "Dentistry", ...HEALTH_COURSES.map((c) => c.name)].join(", ")}: notes, question banks and papers are on OmpathStudy.</p></div><a href={`${MAIN}/`} className="inline-flex h-12 items-center gap-3 rounded-lg bg-white px-6 text-[1.0625rem] font-bold text-[hsl(var(--ink))]">Go to OmpathStudy<ArrowRight className="h-5 w-5" aria-hidden /></a></div></section>
    </div>
  );
}
