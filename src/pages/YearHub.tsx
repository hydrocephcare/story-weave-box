import { useEffect, useState } from "react";
import TaughtThisWeek from "@/components/TaughtThisWeek";
import ContinueReading from "@/components/ContinueReading";
import { loadTrail } from "@/lib/readingTrail";
import { getAllCategories } from "@/lib/store";
import HomeLatest from "@/components/HomeLatest";
import PageBand from "@/components/PageBand";
import UnitPhotoTile from "@/components/UnitPhotoTile";
import { photosOnce } from "@/components/UnitTile";
import { unitLabel } from "@/lib/unitGroups";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowRight, FileText, BookMarked, ChevronDown, BookOpen, ClipboardCheck, GraduationCap, ListChecks, Pill, Flame, Stethoscope, Trophy } from "lucide-react";
import {
  YEAR_CATEGORIES,
  getPublishedArticleSummaries,
  getCategoryDisplayName,
  type Article,
} from "@/lib/store";
import { notesForYear } from "@/data/staticNotes";
import { Helmet } from "react-helmet-async";
import { getUnitsForYear, unitPath, type Unit } from "@/lib/academic";
import { SITE_URL } from "@/lib/seo";
import YearUnitNotes from "@/components/YearUnitNotes";
import YearLibrarySection from "@/components/YearLibrarySection";
import { TodayClasses } from "@/components/StudyPanel";
import { useAuth } from "@/hooks/useAuth";

const YEAR_NUMBERS = [1, 2, 3, 4, 5, 6] as const;
const YEAR3_PRIORITY = [
  { title: "Paper 1", description: "Bacteriology and Parasitology II / Medical Entomology", to: "/blog?year=Year%203&track=paper-1" },
  { title: "Paper 2", description: "Medical Mycology and Medical Virology", to: "/blog?year=Year%203&track=paper-2" },
  { title: "General & Systemic Pathology", description: "General principles and organ-system pathology", to: "/blog?year=Year%203&unit=Year%203%3A%20General%20Pathology" },
  { title: "Haematology", description: "Dr. Orata’s reviewed 108-question MCQ bank", to: "/exams/7fd6b778-ec52-4e41-ac34-ee69a7bbe68d/start" },
];

export default function YearHub() {
  const { yearNumber } = useParams();
  const [ttOpen, setTtOpen] = useState(() => typeof window !== "undefined" && window.innerWidth >= 768);
  const navigate = useNavigate();
  const parsedYear = Number(yearNumber);
  const { user } = useAuth();
  const isValidYear = YEAR_NUMBERS.includes(parsedYear as (typeof YEAR_NUMBERS)[number]);

  // Hooks must run unconditionally on every render (Rules of Hooks) — the
  // "invalid year" early return happens further down, after all of them,
  // and each effect guards itself with isValidYear instead.
  const [yearArticles, setYearArticles] = useState<Article[]>([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [canonicalUnits, setCanonicalUnits] = useState<Unit[]>([]);
  const [categoryUnits, setCategoryUnits] = useState<Unit[]>([]);
  const [unitsLoading, setUnitsLoading] = useState(true);
  const [recentError, setRecentError] = useState(false);
  const [unitsError, setUnitsError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [unitStats, setUnitStats] = useState<Map<string, { total: number; read: number }>>(new Map());

  const yearLabel = isValidYear ? `Year ${parsedYear}` : "";
  const units = isValidYear ? (YEAR_CATEGORIES[yearLabel] || []) : [];
  useEffect(() => {
    if (!isValidYear) return;
    let on = true;
    setCategoryUnits([]);
    setUnitStats(new Map());
    void Promise.all([getAllCategories().catch(() => []), loadTrail(user?.id ?? null, 300).catch(() => [])]).then(([cats, trail]) => {
      if (!on) return;
      const m = new Map<string, { total: number; read: number }>();
      const yearCategories = (cats as { name: string; articles: number }[]).filter((c) => c.name.startsWith(yearLabel + ":"));
      setCategoryUnits(yearCategories.map((category) => ({
        id: `category:${category.name}`,
        name: getCategoryDisplayName(category.name),
        slug: "",
        legacy_category: category.name,
      } as Unit)));
      for (const c of yearCategories) m.set(c.name, { total: c.articles, read: 0 });
      for (const t of trail) if (t.done) { const e = m.get(t.category); if (e) e.read += 1; }
      setUnitStats(m);
    });
    return () => { on = false; };
  }, [isValidYear, yearLabel, user?.id]);
  const hasAponeurosis = parsedYear === 1 || parsedYear === 2;

  useEffect(() => {
    if (!isValidYear) { setRecentLoading(false); return; }
    let alive = true;
    setRecentLoading(true);
    setRecentError(false);
    getPublishedArticleSummaries(yearLabel).then(list => {
      if (!alive) return;
      const sorted = [...list].sort((a, b) =>
        new Date(b.updated_at || b.created_at).getTime() -
        new Date(a.updated_at || a.created_at).getTime()
      );
      setYearArticles(sorted);
      setRecentLoading(false);
    }).catch(() => {
      if (!alive) return;
      setYearArticles([]);
      setRecentError(true);
      setRecentLoading(false);
    });
    return () => { alive = false; };
  }, [isValidYear, yearLabel, retryKey]);

  useEffect(() => {
    if (!isValidYear) { setUnitsLoading(false); return; }
    let alive = true;
    setCanonicalUnits([]);
    setUnitsLoading(true);
    setUnitsError(false);
    getUnitsForYear(parsedYear).then((list) => {
      if (!alive) return;
      setCanonicalUnits(list);
      setUnitsLoading(false);
    }).catch(() => {
      if (!alive) return;
      setCanonicalUnits([]);
      setUnitsError(true);
      setUnitsLoading(false);
    });
    return () => { alive = false; };
  }, [isValidYear, parsedYear, retryKey]);

  if (!isValidYear) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-16 text-center">
        <h1 className="font-serif text-2xl font-bold text-foreground">Invalid year</h1>
        <p className="mt-2 text-sm text-muted-foreground">Please choose a valid year from the menu.</p>
      </div>
    );
  }

  const title = `${yearLabel} Study Materials | Ompath Study`;
  const description =
    `Browse ${yearLabel} medical study notes, flashcards, MCQs, and exams on Ompath Study.`;
  const keywords =
    `OmpathStudy, ${yearLabel}, medical students Kenya, nursing students Kenya, study notes, MCQs, flashcards, exams, medical education Kenya`;

  const inYear = encodeURIComponent(yearLabel);
  const quick = [
    { label: "Notes", to: `/blog?year=${inYear}`, icon: BookOpen },
    { label: "MCQs", to: `/mcqs?year=${inYear}`, icon: ListChecks },
    { label: "Past papers", to: `/papers?year=${parsedYear}`, icon: FileText },
    { label: "Flashcards", to: `/flashcards?year=${inYear}`, icon: GraduationCap },
    { label: "Timed exams", to: `/exams?year=${inYear}`, icon: Trophy },
    { label: "Books", to: `/books/year-${parsedYear}`, icon: BookMarked },
    ...(parsedYear <= 4 || parsedYear === 6 ? [{ label: "Course outlines", to: `/course-outlines/year-${parsedYear}`, icon: ClipboardCheck }] : []),
    ...(parsedYear >= 4 ? [{ label: "Clinical simulator", to: "/clinical", icon: Stethoscope }, { label: "Pharmacology", to: "/pharmacology", icon: Pill }, { label: "Must-knows", to: "/must-knows", icon: Flame }] : []),
  ];
  // Merge canonical units with live published categories and static catalogue
  // entries. Partial DB coverage must not hide existing year-specific resources.
  const mergedUnits = (() => {
    const byName = new Map<string, { name: string; to: string; total: number; read: number; slugged: boolean }>();
    const candidates = [
      ...canonicalUnits,
      ...categoryUnits,
      ...units.map((name) => ({ id: `static:${name}`, name, slug: "", legacy_category: `${yearLabel}: ${name}` } as Unit)),
    ];
    const counted = new Set<string>();
    for (const unit of candidates) {
      // "Paediatrics" and "Pediatrics and Child Health" are one unit to a student
      const name = unitLabel(unit.legacy_category || `${yearLabel}: ${unit.name}`);
      const category = unit.legacy_category || `${yearLabel}: ${unit.name}`;
      const stat = counted.has(category) ? undefined : unitStats.get(category);
      counted.add(category);
      const to = unit.slug ? unitPath(parsedYear, unit.slug) : `/blog?year=${inYear}&unit=${encodeURIComponent(category)}`;
      const held = byName.get(name.toLowerCase());
      if (!held) { byName.set(name.toLowerCase(), { name, to, total: stat?.total ?? 0, read: stat?.read ?? 0, slugged: !!unit.slug }); continue; }
      held.total += stat?.total ?? 0; held.read += stat?.read ?? 0;
      if (!held.slugged && unit.slug) { held.to = to; held.slugged = true; }
    }
    return [...byName.values()].sort((a, b) => b.total - a.total);
  })();

  const pictured = mergedUnits.filter((u) => u.total > 0).slice(0, 8);
  const photos = photosOnce(pictured.map((u) => u.name));
  const listed = mergedUnits.filter((u) => !pictured.includes(u));
  const detail = (u: { total: number; read: number }) => (u.total ? `${u.total} notes${u.read ? `, ${u.read} read` : ""}` : "Open unit");

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="keywords" content={keywords} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={`${SITE_URL}/year/${parsedYear}`} />
        <link rel="canonical" href={`${SITE_URL}/year/${parsedYear}`} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
      </Helmet>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: yearLabel }]}
        title={yearLabel}
        lead={`Notes, questions, past papers and files for ${yearLabel}, unit by unit.`}
        tabs={YEAR_NUMBERS.map((y) => ({ value: y, label: `Year ${y}` }))}
        tab={parsedYear}
        onTab={(y) => y && navigate(`/year/${y}`)}
      />

      <div className="mx-auto max-w-6xl px-5 pb-6">
        <nav aria-label="Year shortcuts" className="flex flex-wrap gap-x-7 border-b border-border py-3">
          {quick.map((x) => <Link key={x.label} to={x.to} className="flex items-center gap-2 py-2 text-[15px] font-semibold hover:text-primary"><x.icon className="h-[18px] w-[18px] shrink-0 text-primary" aria-hidden />{x.label}</Link>)}
        </nav>

        <section className="pt-8" aria-labelledby="year-units">
          <h2 id="year-units" className="font-serif text-2xl font-bold tracking-tight">Units</h2>
          {unitsError && <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-500/10 p-3 text-sm"><span>Live unit data is temporarily unavailable. The year curriculum links remain available.</span><button type="button" onClick={() => setRetryKey((value) => value + 1)} className="font-bold text-primary hover:underline">Try again</button></div>}
          {unitsLoading && !pictured.length ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[4/3] animate-pulse rounded-xl bg-muted" />)}</div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{pictured.map((u) => <UnitPhotoTile key={u.name} name={u.name} photo={photos.get(u.name)} detail={detail(u)} to={u.to} />)}</div>
              {!!listed.length && <ul className="mt-4 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">{listed.map((u) => <li key={u.name} className="border-b border-border/70"><Link to={u.to} className="flex items-baseline justify-between gap-3 py-2.5 text-[15px] font-semibold hover:text-primary"><span className="min-w-0">{u.name}</span>{u.total > 0 && <span className="shrink-0 text-xs font-normal text-muted-foreground">{detail(u)}</span>}</Link></li>)}</ul>}
            </>
          )}
        </section>

        <ContinueReading year={parsedYear} className="mt-10" />

        <section className="mt-10 grid overflow-hidden rounded-xl bg-[hsl(var(--ink))] text-white md:grid-cols-[1.4fr_1fr]" aria-label="Exam preparation">
          <div className="p-6 sm:p-7">
            <h2 className="font-serif text-2xl font-bold">Preparing for a CAT or exam?</h2>
            <p className="mt-1.5 max-w-lg text-[15px] leading-relaxed text-white/75">Work through real {yearLabel} papers, then sit one against the clock.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to={`/papers?year=${parsedYear}`} className="inline-flex h-11 items-center rounded-lg bg-[hsl(var(--highlight))] px-5 text-sm font-bold text-slate-900 hover:brightness-105">Open past papers</Link>
              <Link to={`/exams?year=${inYear}`} className="inline-flex h-11 items-center rounded-lg bg-white/10 px-5 text-sm font-bold hover:bg-white/20">Sit a timed exam</Link>
            </div>
          </div>
          <ul className="border-t border-white/10 bg-white/5 px-6 py-4 sm:px-7 md:border-l md:border-t-0 md:py-6">
            {[
              ...(parsedYear === 4 ? [{ label: "Internal Medicine and Psychiatry hub", to: "/year-4/semester-one-exam-hub" }, { label: "Internal medicine, system by system", to: "/imed" }] : []),
              ...(parsedYear === 3 ? YEAR3_PRIORITY.map((x) => ({ label: x.title, to: x.to })) : []),
              ...(hasAponeurosis ? [{ label: "Aponeurosis image spot bank", to: `/blog?year=${inYear}&unit=${encodeURIComponent(`${yearLabel}: Aponeurosis - Anatomy`)}` }] : []),
              { label: "Revise by CAT", to: `/exam-revision?year=${parsedYear}` },
              ...(notesForYear(parsedYear).length ? [{ label: "Curated lecture notes", to: `/notes?year=${parsedYear}` }] : []),
            ].map((x) => <li key={x.label} className="border-b border-white/10 last:border-0"><Link to={x.to} className="flex items-center justify-between gap-3 py-2.5 text-[15px] font-semibold hover:text-[hsl(var(--highlight))]">{x.label}<ArrowRight className="h-4 w-4 shrink-0 text-white/50" aria-hidden /></Link></li>)}
          </ul>
        </section>

        {recentError && (parsedYear === 2 || parsedYear === 3) && <div role="status" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-500/10 p-3 text-sm"><span>Live article summaries are temporarily unavailable. Curated static notes remain available.</span><button type="button" onClick={() => setRetryKey((value) => value + 1)} className="font-bold text-primary hover:underline">Try again</button></div>}
        <HomeLatest year={parsedYear} className="mt-12" />

        {(parsedYear === 2 || parsedYear === 3) && !recentLoading && <YearUnitNotes year={parsedYear} articles={yearArticles} />}
        <TaughtThisWeek year={parsedYear} className="mt-10" />

        <div className="mt-10 border-t border-border">
          {/* on wide screens a signed-in student already has today's classes in the study desk beside the page */}
          <details open={ttOpen} onToggle={(e) => setTtOpen((e.currentTarget as HTMLDetailsElement).open)} className={`group border-b border-border ${user ? "xl:hidden" : ""}`}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 font-serif text-lg font-bold [&::-webkit-details-marker]:hidden">Today's classes<ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary>
            <div className="pb-5"><TodayClasses year={parsedYear} wide /></div>
          </details>
          <details className="group border-b border-border">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 font-serif text-lg font-bold [&::-webkit-details-marker]:hidden">Course files: textbooks, slides and handouts<ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary>
            <div className="pb-5"><YearLibrarySection year={parsedYear} /></div>
          </details>
        </div>
      </div>
    </div>
  );
}
