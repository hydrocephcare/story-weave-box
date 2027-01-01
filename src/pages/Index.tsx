import { useCampusPlan } from "@/lib/campus";
import { HEALTH_COURSES } from "@/lib/courses.js";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, CloudUpload, Search } from "lucide-react";
import { useScopedYear } from "@/hooks/useMyYear";
import { useAuth } from "@/hooks/useAuth";
import { getAllCategories } from "@/lib/store";
import { updateMetaTags } from "@/lib/seo";
import { unitsOfYear, type CategoryCount } from "@/lib/unitGroups";
import UnitPhotoTile from "@/components/UnitPhotoTile";
import { photosOnce } from "@/components/UnitTile";
import { cn } from "@/lib/utils";

const ContinueReading = lazy(() => import("@/components/ContinueReading"));
const MyDecksCard = lazy(() => import("@/components/MyDecksCard"));
const QuestionOfTheDay = lazy(() => import("@/components/QuestionOfTheDay"));
const HomeLatest = lazy(() => import("@/components/HomeLatest"));
const HomeExams = lazy(() => import("@/components/HomeExams"));
const HomeNews = lazy(() => import("@/components/HomeNews"));
const HomeHealth = lazy(() => import("@/components/HomeMore").then((m) => ({ default: m.HomeHealth })));
const HomeNext = lazy(() => import("@/components/next/HomeNext"));
const HomeStories = lazy(() => import("@/components/HomeMore").then((m) => ({ default: m.HomeStories })));

/** Defer lower-page modules so they do not compete with the homepage's first render. */
function DeferredHomeSection({ children, minHeight = 80 }: { children: ReactNode; minHeight?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    if (!("IntersectionObserver" in window)) { setReady(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setReady(true); observer.disconnect(); }
    }, { rootMargin: "220px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={host} style={ready ? undefined : { minHeight }}>
      {ready ? <Suspense fallback={<div aria-hidden className="min-h-16 animate-pulse rounded-xl bg-muted/40" />}>{children}</Suspense> : null}
    </div>
  );
}

/** What students come for, in the order they need it. Everything else is in the menu. */
const TOOLS = [
  ["/blog", "Study notes", "Every subject, in plain words"], ["/mcqs", "MCQ banks", "An explanation on every answer"], ["/papers", "Past papers", "CATs and end-of-semester exams"],
  ["/exams", "Timed exams", "Sit a full paper against the clock"], ["/topics", "Topics A to Z", "One page for each condition or drug"], ["/clinical", "Clinical cases", "Patients, OSCE stations and images"],
  ["/pharmacology", "Pharmacology", "Drug cards and a drug quiz"], ["/essays", "Essay questions", "Model answers, one tap away"], ["/must-knows", "Must-knows", "The facts examiners come back to"], ["/flashcards", "Flashcards", "Short decks for every subject"], ["/revision-planner", "Revision planner", "A day-by-day plan to your exam"], ["/performance", "My progress", "Your strong and weak units"],
] as const;

const YEARS = [1, 2, 3, 4, 5, 6];
const H2 = "hx text-[1.9rem] leading-tight sm:text-[2.75rem]", WRAP = "mx-auto w-full max-w-[1280px] px-5";

export default function Index() {
  const { year: homeYear } = useScopedYear();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<CategoryCount[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoryLoadError, setCategoryLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const plan = useCampusPlan();
  const year = plan ? pickedYear ?? homeYear ?? 4 : null; // no year for readers who follow no course plan of ours

  useEffect(() => {
    updateMetaTags({
      title: "Medical Study Notes, MCQs, Past Papers & Flashcards | OmpathStudy",
      description: "Explore medical study notes, MCQ banks, past papers, flashcards, clinical cases and revision tools for every health course, arranged by subject.",
    });
    let active = true;
    getAllCategories()
      .then((rows) => { if (active) { setCategories(rows); setCategoryLoadError(false); } })
      .catch(() => { if (active) { setCategories([]); setCategoryLoadError(true); } })
      .finally(() => { if (active) setLoadingCategories(false); });
    return () => { active = false; };
  }, []);

  const units = useMemo(() => unitsOfYear(categories, year), [categories, year]);
  const photos = useMemo(() => photosOnce(units.slice(0, 8).map((u) => u.name)), [units]);
  const allCounts = categories.reduce((sum, category) => ({
    notes: sum.notes + category.articles,
    mcqs: sum.mcqs + category.mcqs,
    flashcards: sum.flashcards + category.flashcards,
  }), { notes: 0, mcqs: 0, flashcards: 0 });
  const haveCounts = !loadingCategories && !categoryLoadError && allCounts.notes + allCounts.mcqs + allCounts.flashcards > 0;
  const unitTo = (category: string, name: string) => year ? `/blog?year=${encodeURIComponent("Year " + year)}&unit=${encodeURIComponent(category)}` : `/blog?unit=${encodeURIComponent(name)}`;

  return (
    <div className="min-h-dvh bg-background">
      <section className="bg-[hsl(var(--ink))] text-white">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-12 px-5 pb-14 pt-12 sm:pb-24 sm:pt-20 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-20">
          <div>
            <h1 className="hx text-[3rem] leading-[1.02] sm:text-[5rem] sm:leading-[0.98]">
              Learn it.<br />Practise it.<br /><span className="text-[hsl(var(--highlight))]">Remember it.</span>
            </h1>
            <p className="mt-6 max-w-lg text-xl leading-relaxed text-white/75">Notes, question banks, past papers and flashcards for medicine, nursing, clinical medicine, pharmacy, laboratory and every other health course.</p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                navigate(user ? (query.trim() ? "/search?q=" + encodeURIComponent(query.trim()) : "/search") : (query.trim() ? "/blog?q=" + encodeURIComponent(query.trim()) : "/blog"));
              }}
              role="search"
              className="mt-9 flex h-[4.5rem] max-w-xl items-center rounded-full bg-white focus-within:ring-2 focus-within:ring-[hsl(var(--highlight))]"
            >
              <Search className="ml-5 sm:ml-7 h-6 w-6 shrink-0 text-slate-500" aria-hidden />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a topic, drug or question" aria-label="Search learning resources" className="h-full min-w-0 flex-1 bg-transparent px-3 text-base sm:px-4 sm:text-lg text-slate-900 placeholder:text-slate-500 focus:outline-none" />
              <button type="submit" className="mr-2 h-14 rounded-full bg-[hsl(var(--highlight))] px-5 sm:px-7 text-base font-bold text-slate-900 hover:brightness-105">Search</button>
            </form>
            {haveCounts && (
              <dl className="mt-8 flex flex-wrap gap-x-9 gap-y-3">
                {([["notes", allCounts.notes, "/blog"], ["MCQ sets", allCounts.mcqs, "/mcqs"], ["flashcard sets", allCounts.flashcards, "/flashcards"]] as const).map(([label, n, to]) => (
                  <Link key={label} to={to} className="group flex flex-col-reverse"><dt className="text-base text-white/70 group-hover:text-white group-hover:underline">{label}</dt><dd className="hx text-[2rem] tabular-nums">{n.toLocaleString()}</dd></Link>
                ))}
              </dl>
            )}
          </div>
          <div className="relative flex flex-col justify-center">
            <div className="rounded-[2rem] bg-background p-6 text-foreground shadow-2xl empty:hidden sm:p-9">
            <Suspense fallback={<div aria-hidden className="h-72 animate-pulse rounded-xl bg-muted" />}><QuestionOfTheDay /></Suspense>
            </div>
          </div>
        </div>
      </section>

      <section className={cn(WRAP, "pt-12 sm:pt-20")} aria-labelledby="home-course">
        <h2 id="home-course" className={H2}>What are you studying?</h2>
        <ul className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">{[{ slug: "", name: "Medicine", to: year ? `/year/${year}` : "/blog" }, { slug: "", name: "Dentistry", to: "/dental" }, ...HEALTH_COURSES.map((c) => ({ slug: c.slug, name: c.name, to: `/course/${c.slug}` }))].map((c) => <li key={c.to}><Link to={c.to} className="group flex h-full min-h-20 items-center justify-between gap-3 rounded-2xl bg-muted px-5 py-4 text-[1.0625rem] font-bold leading-snug transition-colors hover:bg-primary hover:text-primary-foreground sm:text-lg">{c.name}<ArrowRight className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:translate-x-1 group-hover:text-current max-sm:hidden" aria-hidden /></Link></li>)}</ul>
      </section>

      <DeferredHomeSection minHeight={420}><HomeNews /></DeferredHomeSection>

      <DeferredHomeSection minHeight={420}><HomeNext /></DeferredHomeSection>

      <section className={cn(WRAP, "pt-14 sm:pt-24")} aria-labelledby="home-units">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <h2 id="home-units" className={H2}>{plan ? "Pick up your unit" : "Start with a subject"}</h2>
          {plan && <div className="flex w-full rounded-full bg-muted p-1.5 sm:w-auto" role="group" aria-label="Choose your year">
            {YEARS.map((y) => (
              <button key={y} type="button" aria-pressed={year === y} onClick={() => setPickedYear(y)} className={cn("h-11 flex-1 rounded-full text-base font-semibold transition-colors sm:flex-none sm:px-5", year === y ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}><span className="hidden sm:inline">Year </span>{y}</button>
            ))}
          </div>}
        </div>
        {loadingCategories ? (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[4/3] animate-pulse rounded-xl bg-muted" />)}</div>
        ) : units.length > 0 ? (
          <>
            <div className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
              {units.slice(0, 8).map((u) => (
                <UnitPhotoTile key={u.key} name={u.name} photo={photos.get(u.name)} to={unitTo(u.category, u.name)} detail={[u.articles && `${u.articles} notes`, u.mcqs && `${u.mcqs} MCQ sets`].filter(Boolean).join(", ") || `${u.flashcards} flashcard sets`} />
              ))}
            </div>
            {units.length > 8 && <p className="mt-7 text-base leading-8 text-muted-foreground">{year ? `Also in Year ${year}` : "More subjects"}: {units.slice(8, 20).map((u, i) => <span key={u.key}>{i > 0 && ", "}<Link to={unitTo(u.category, u.name)} className="font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline">{u.name}</Link></span>)}</p>}
          </>
        ) : (
          <p className="mt-5 text-sm text-muted-foreground">{categoryLoadError ? "The unit list could not be loaded just now. " : "Notes are on the way. "}<Link to={year ? "/year/" + year : "/blog"} className="font-semibold text-primary hover:underline">{year ? `Open the Year ${year} page` : "Open all notes"}</Link></p>
        )}
        <Link to={year ? "/year/" + year : "/blog"} className="mt-7 inline-flex items-center gap-2 text-lg font-bold text-primary">{year ? `Everything for Year ${year}` : "All subjects"}<ArrowRight className="h-5 w-5" aria-hidden /></Link>
      </section>

      <section className={WRAP} aria-label="Recent study activity">
        <div className="grid gap-8 empty:hidden lg:grid-cols-2 lg:gap-12 [&:has(section)]:pt-12">
          <DeferredHomeSection minHeight={0}><ContinueReading year={homeYear ?? undefined} /></DeferredHomeSection>
          {user && <DeferredHomeSection minHeight={0}><MyDecksCard /></DeferredHomeSection>}
        </div>
      </section>

      <section className={cn(WRAP, "pt-16 sm:pt-28")} aria-labelledby="exam-season">
        <div className="overflow-hidden rounded-[2rem] bg-[hsl(var(--ink))] text-white lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="p-7 sm:p-14">
            <h2 id="exam-season" className={H2}>Revise for the exam you are about to sit</h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/75">{plan ? "Units whose exams come round soonest are first. Each opens with its CATs and main exams, semester by semester." : "Choose a subject. Each opens with its tests, main exams and practice questions, all with answers."}</p>
            <DeferredHomeSection minHeight={220}><HomeExams year={year} /></DeferredHomeSection>
            <Link to={year ? "/exam-revision?year=" + year : "/exam-revision"} className="mt-8 inline-flex h-14 items-center gap-2 rounded-full bg-[hsl(var(--highlight))] px-8 text-lg font-bold text-slate-900 hover:brightness-105">{year ? `See all Year ${year} exams` : "See all exams"}</Link>
          </div>
          <div className="border-t border-white/10 bg-white/[0.06] p-7 sm:p-14 lg:border-l lg:border-t-0">
            <CloudUpload className="h-8 w-8 text-[hsl(var(--highlight))]" aria-hidden />
            <h3 className="hx mt-5 text-[1.75rem] leading-tight">Have a paper we don't?</h3>
            <p className="mt-3 text-lg leading-relaxed text-white/75">Upload a CAT or past paper as a PDF or photos. It becomes questions with answers, and it unlocks more answers for you.</p>
            <Link to="/contribute" className="mt-7 inline-flex h-14 items-center rounded-full border border-white/30 px-8 text-lg font-bold hover:bg-white/10">Upload a paper</Link>
          </div>
        </div>
      </section>

      <section className={cn(WRAP, "pt-16 sm:pt-28")} aria-labelledby="home-tools">
        <h2 id="home-tools" className={H2}>Your study tools</h2>
        <ul className="mt-8 grid gap-x-14 sm:mt-12 sm:grid-cols-2 lg:grid-cols-3">{TOOLS.map(([to, name, what]) => <li key={to} className="border-b hx-line"><Link to={to} className="group flex items-center justify-between gap-4 py-6"><span><span className="hx block text-[1.5rem] leading-tight group-hover:text-primary">{name}</span><span className="mt-1.5 block text-base text-muted-foreground">{what}</span></span><ArrowRight className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:translate-x-1.5" aria-hidden /></Link></li>)}</ul>
      </section>

      <DeferredHomeSection minHeight={420}><HomeLatest year={year} /></DeferredHomeSection>

      <DeferredHomeSection minHeight={600}><HomeHealth /></DeferredHomeSection>

      <DeferredHomeSection minHeight={300}><HomeStories /></DeferredHomeSection>

      <section className="mt-20 hx-soft sm:mt-32" aria-label="Our other sites"><div className={cn(WRAP, "grid gap-12 py-16 sm:py-24 md:grid-cols-2 md:gap-20")}>
        {([["/health", "Not a health student?", "Check a symptom, a medicine or a test result, and read health news.", "OmpathStudy Health"], ["/courses", "Studying something else?", "Past papers with answers for IT, business, hospitality, social sciences, science and engineering.", "Other courses"]] as const).map(([to, h, text, go]) => <div key={to}><h2 className={H2}>{h}</h2><p className="mt-4 max-w-md text-lg leading-relaxed text-foreground/70">{text}</p><Link to={to} className="mt-7 inline-flex h-14 items-center gap-2.5 rounded-full bg-primary px-8 text-lg font-bold text-primary-foreground hover:bg-primary/90">{go}<ArrowRight className="h-5 w-5" aria-hidden /></Link></div>)}
      </div></section>
    </div>
  );
}
