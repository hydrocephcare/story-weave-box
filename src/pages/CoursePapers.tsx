import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, BookOpen, ClipboardCheck, FileText, Layers, Pill, Stethoscope, Upload } from "lucide-react";
import { HEALTH_COURSES } from "@/lib/courses.js";
import { chooseTrack, setHealthCourse } from "@/lib/courseTrack";
import { PAGE_META } from "@/lib/pageMeta";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import NotFound from "@/pages/NotFound";

type Paper = { slug: string; course?: string; title: string; unit: string; year: number | null; university: string | null; assessment: string; exam_year: string; question_count: number };
const wrap = "mx-auto w-full max-w-[1180px] px-6";
const TOOLS = [["/mcqs", "Question banks", "With answers and explanations", ClipboardCheck], ["/flashcards", "Flashcards", "Quick recall, unit by unit", Layers], ["/pharmacology", "Drug cards", "Mechanism, uses and warnings", Pill], ["/clinical", "Clinical practice", "Cases, stations and signs", Stethoscope]] as const;
/** The page of one health course: its subjects, the practice tools and the papers its students added. */
export default function CoursePapers() {
  const { course = "" } = useParams(), c = HEALTH_COURSES.find((x) => x.slug === course), [papers, setPapers] = useState<Paper[] | null>(null);
  useEffect(() => {
    if (!c) return; let on = true; setPapers(null); chooseTrack("medicine"); setHealthCourse(c.slug);
    updateMetaTags({ ...PAGE_META[`/course/${c.slug}`], url: `${SITE_URL}/course/${c.slug}`, type: "website" });
    fetch(`/api/contribute?course=${c.slug}`).then((r) => (r.ok ? r.json() : { papers: [] })).then((d) => { if (on) setPapers((d.papers ?? []).filter((p: Paper) => p.course === c.slug)); }, () => { if (on) setPapers([]); });
    return () => { on = false; };
  }, [c]);
  if (!c) return <NotFound />;
  const add = `/contribute?course=${c.slug}`, low = c.name.toLowerCase();
  return (
    <div className={`${wrap} pb-16 pt-6 sm:pt-8`}>
      <header className="site-ink rounded-3xl px-6 py-8 sm:px-10 sm:py-12">
        <nav aria-label="Breadcrumb" className="text-[0.9375rem] text-white/70"><Link to="/" className="hover:underline">OmpathStudy</Link><span aria-hidden> / </span>{c.name}</nav>
        <h1 className="hx mt-4 text-[2rem] leading-[1.08] sm:text-[2.75rem]">{c.name}</h1>
        <p className="mt-3 max-w-2xl text-[1.0625rem] leading-relaxed text-white/80 sm:text-lg">{c.learn}</p>
        <Link to={add} className="mt-6 inline-flex h-12 items-center gap-2.5 rounded-xl bg-white px-5 text-base font-bold text-[hsl(var(--ink))]"><Upload className="h-5 w-5" aria-hidden />Add {low} papers</Link>
      </header>
      <section className="mt-12"><h2 className="hx text-[1.5rem] sm:text-[1.75rem]">Which subject are you studying?</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{c.units.map((u: { name: string; to: string }) => <li key={u.name}><Link to={u.to} className="group flex items-center gap-4 rounded-2xl bg-foreground/[0.045] p-5 hover:bg-foreground/[0.08]"><BookOpen className="h-6 w-6 shrink-0 text-primary" aria-hidden /><span className="flex-1 text-[1.0625rem] font-bold">{u.name}</span><ArrowRight className="h-5 w-5 text-primary transition-transform group-hover:translate-x-1" aria-hidden /></Link></li>)}</ul>
      </section>
      <section className="mt-12"><h2 className="hx text-[1.5rem] sm:text-[1.75rem]">Practise</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{TOOLS.map(([to, name, what, Icon]) => <li key={to}><Link to={to} className="group block h-full rounded-2xl border border-foreground/10 p-5 hover:border-primary"><Icon className="h-6 w-6 text-primary" aria-hidden /><span className="mt-3 block text-[1.0625rem] font-bold group-hover:underline">{name}</span><span className="mt-0.5 block text-base text-foreground/65">{what}</span></Link></li>)}</ul>
      </section>
      <section className="mt-12"><h2 className="hx text-[1.5rem] sm:text-[1.75rem]">{c.name} past papers</h2>
        {!papers ? <div className="mt-5 h-24 animate-pulse rounded-2xl bg-foreground/[0.05]" aria-label="Loading" />
          : papers.length ? <ul className="mt-3 divide-y divide-foreground/10">{papers.map((p) => <li key={p.slug}><Link to={`/contributed/${p.slug}`} className="group flex items-start gap-4 py-4"><FileText className="mt-0.5 h-6 w-6 shrink-0 text-primary" aria-hidden /><span className="min-w-0"><span className="block text-[1.0625rem] font-bold leading-snug group-hover:underline">{p.title}</span><span className="mt-1 block text-[0.9375rem] text-foreground/65">{[p.unit !== "General" && p.unit, p.assessment, p.exam_year, p.question_count ? `${p.question_count} questions` : "", p.university].filter(Boolean).join(", ")}</span></span></Link></li>)}</ul>
          : <div className="mt-5 flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-primary/[0.08] p-6 sm:p-8"><div className="max-w-xl"><p className="text-lg font-bold">Be the first to add a {low} paper</p><p className="mt-1 text-base leading-relaxed text-foreground/75">Take clear photos or send a PDF. We sort it, add answers and explanations, and show it here. Three accepted papers give you 14 days of Premium.</p></div><Link to={add} className="inline-flex h-12 items-center gap-2.5 rounded-xl bg-primary px-5 text-base font-bold text-primary-foreground"><Upload className="h-5 w-5" aria-hidden />Add papers</Link></div>}
        <Link to="/papers" className="mt-6 inline-flex items-center gap-2 text-[1.0625rem] font-bold text-primary hover:underline">Papers in the same subjects from every course<ArrowRight className="h-5 w-5" aria-hidden /></Link>
      </section>
    </div>
  );
}
