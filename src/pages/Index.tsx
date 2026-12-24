import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, Download, BookOpen, BookMarked, BriefcaseMedical, CalendarDays,
  ClipboardList, FileText, FlaskConical, GraduationCap, Library,
  ListChecks, Microscope, Pill, Search, Stethoscope,
} from "lucide-react";
import { useScopedYear } from "@/hooks/useMyYear";
import { useAuth } from "@/hooks/useAuth";
import { getAllCategories, getCategoryDisplayName, getYearFromCategory, YEAR_CATEGORIES } from "@/lib/store";
import { updateMetaTags } from "@/lib/seo";
import { notesForYear } from "@/data/staticNotes";

const ContinueReading = lazy(() => import("@/components/ContinueReading"));
const MyDecksCard = lazy(() => import("@/components/MyDecksCard"));
const QuestionOfTheDay = lazy(() => import("@/components/QuestionOfTheDay"));
const DrugOfTheDay = lazy(() => import("@/components/DrugOfTheDay"));
const RecentlyPublished = lazy(() => import("@/components/RecentlyPublished"));
const HomeStories = lazy(() => import("@/components/HomeStories"));
const ContestPromo = lazy(() => import("@/components/ContestPromo"));
const FriendZoneTeaser = lazy(() => import("@/components/FriendZoneTeaser"));
const CoursePicker = lazy(() => import("@/components/CoursePicker"));

type Category = { name: string; articles: number; flashcards: number; mcqs: number };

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

const staticUnitsFor = (year: number) => [...new Set(notesForYear(year).map((note) => note.unit))];

const QUICK_LINKS = [
  { to: "/blog", label: "Study notes", detail: "Topic explanations and revision notes", icon: BookOpen },
  { to: "/mcqs", label: "MCQ banks", detail: "Practise questions with answers", icon: ListChecks },
  { to: "/papers", label: "Past papers", detail: "CATs, end-of-semester and model answers", icon: FileText },
  { to: "/flashcards", label: "Flashcards", detail: "Active recall and spaced repetition", icon: GraduationCap },
  { to: "/exams", label: "Timed exams", detail: "Attempt full-length practice papers", icon: ClipboardList },
  { to: "/essays", label: "Essays & SAQs", detail: "Structured written questions and model answers", icon: FileText },
  { to: "/topics", label: "Topics A–Z", detail: "Find a subject or clinical topic", icon: Library },
];

const MORE_LINKS = [
  { to: "/anki-card-maker", label: "Anki Card Maker (free)", detail: "Turn lecture files into Anki flashcards", icon: Download },
  { to: "/clinical", label: "Clinical cases", detail: "Apply knowledge to patient scenarios", icon: Stethoscope },
  { to: "/clinical/osce", label: "OSCE practice", detail: "Stations, examinations and clinical skills", icon: BriefcaseMedical },
  { to: "/clinical/osce-2019", label: "Internal Medicine OSCE bank", detail: "Past stations with clinical images, ECGs and model answers", icon: ClipboardList },
  { to: "/clinical/osce-stations", label: "Image and imaging OSCE stations", detail: "Practise clinical photographs and radiology interpretation", icon: Microscope },
  { to: "/pharmacology", label: "Pharmacology", detail: "Drug cards, mechanisms and quizzes", icon: Pill },
  { to: "/daily", label: "Daily learning", detail: "Daily dose and weekly review", icon: CalendarDays },
  { to: "/research", label: "Research hub", detail: "Research methods and academic support", icon: FlaskConical },
  { to: "/books", label: "Books and references", detail: "Browse available learning references", icon: BookMarked },
  { to: "/course-outlines", label: "Course outlines", detail: "Browse available course structures and units", icon: Library },
  { to: "/games", label: "Study games", detail: "Quick interactive revision and learning challenges", icon: ListChecks },
  { to: "/contests", label: "Medical contests", detail: "Explore competition rounds and leaderboards", icon: ClipboardList },
  { to: "/new-notes", label: "New notes", detail: "Read the latest published study notes", icon: BookOpen },
  { to: "/recent", label: "Recently added", detail: "Find new notes, questions, flashcards and assessments", icon: CalendarDays },
  { to: "/stories", label: "Student stories", detail: "Read experiences and advice from medical school", icon: BookMarked },
];

export default function Index() {
  const { year: homeYear } = useScopedYear();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoryLoadError, setCategoryLoadError] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    updateMetaTags({
      title: "Medical Study Notes, MCQs, Past Papers & Flashcards | OmpathStudy",
      description: "Explore medical study notes, MCQ banks, past papers, flashcards, clinical cases and revision tools. Browse by course and academic year.",
    });
    let active = true;
    getAllCategories()
      .then((rows) => { if (active) { setCategories(rows); setCategoryLoadError(false); } })
      .catch(() => { if (active) { setCategories([]); setCategoryLoadError(true); } })
      .finally(() => { if (active) setLoadingCategories(false); });
    return () => { active = false; };
  }, []);

  const selectedYearCategories = homeYear
    ? categories
        .filter((category) => getYearFromCategory(category.name) === "Year " + homeYear)
        .sort((a, b) => {
          const order = YEAR_CATEGORIES["Year " + homeYear] || [];
          const ai = order.indexOf(getCategoryDisplayName(a.name));
          const bi = order.indexOf(getCategoryDisplayName(b.name));
          if (ai >= 0 && bi >= 0) return ai - bi;
          if (ai >= 0) return -1;
          if (bi >= 0) return 1;
          return (b.articles + b.mcqs + b.flashcards) - (a.articles + a.mcqs + a.flashcards);
        })
    : [];

  const yearGroups = Array.from({ length: 6 }, (_, index) => {
    const year = index + 1;
    const yearCategories = categories.filter((category) => getYearFromCategory(category.name) === "Year " + year);
    const names = [...new Set([
      ...yearCategories.map((category) => getCategoryDisplayName(category.name)),
      ...staticUnitsFor(year),
    ])];
    const totals = yearCategories.reduce((sum, category) => ({
      notes: sum.notes + category.articles,
      mcqs: sum.mcqs + category.mcqs,
      flashcards: sum.flashcards + category.flashcards,
    }), { notes: 0, mcqs: 0, flashcards: 0 });
    return { year, names, totals };
  });

  const allCounts = categories.reduce((sum, category) => ({
    notes: sum.notes + category.articles,
    mcqs: sum.mcqs + category.mcqs,
    flashcards: sum.flashcards + category.flashcards,
  }), { notes: 0, mcqs: 0, flashcards: 0 });

  return (
    <div className="min-h-dvh bg-background">
      {/* Search-led introduction. No account name, institution or timetable assumptions. */}
      <section className="relative overflow-hidden bg-[hsl(var(--ink))] text-white">
        <div className="relative mx-auto max-w-6xl px-5 pb-10 pt-10 sm:pb-14 sm:pt-14 lg:pb-16 lg:pt-16">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/65">
              {homeYear ? "Selected year · Year " + homeYear : "A better way to study"}
            </p>
            <h1 className="mt-3 max-w-3xl font-serif text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Learn it. Practise it. <span className="whitespace-nowrap text-[hsl(var(--highlight))]">Remember it.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/75 sm:text-lg">
              One place for study notes, question banks, past papers, flashcards and clinical practice. Choose a year to bring the most relevant material forward.
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                navigate(user ? (query.trim() ? "/search?q=" + encodeURIComponent(query.trim()) : "/search") : (query.trim() ? "/blog?q=" + encodeURIComponent(query.trim()) : "/blog"));
              }}
              role="search"
              className="mt-7 flex min-h-14 max-w-2xl overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-white/20 focus-within:ring-2 focus-within:ring-[hsl(var(--highlight))]"
            >
              <span className="flex items-center pl-4 text-slate-500"><Search className="h-5 w-5" aria-hidden /></span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search notes, topics, questions or drugs"
                aria-label="Search learning resources"
                className="min-w-0 flex-1 bg-transparent px-3 py-3.5 text-[15px] text-slate-900 placeholder:text-slate-500 focus:outline-none"
              />
              <button type="submit" className="m-1 inline-flex items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:opacity-90">
                Search <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </form>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/75">
              <a href="#browse-years" className="font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">Browse academic years</a>
              <Link to="/exams" className="hover:text-white">Try a timed exam</Link>
              <Link to="/topics" className="hover:text-white">Explore topics A–Z</Link>
            </div>
          </div>
          <div className="mt-9 grid max-w-2xl grid-cols-3 gap-3 border-t border-white/15 pt-5 sm:mt-10">
            <div><p className="font-serif text-2xl font-bold sm:text-3xl">{loadingCategories || categoryLoadError ? "—" : allCounts.notes.toLocaleString()}</p><p className="mt-0.5 text-xs text-white/60">Published notes</p></div>
            <div><p className="font-serif text-2xl font-bold sm:text-3xl">{loadingCategories || categoryLoadError ? "—" : allCounts.mcqs.toLocaleString()}</p><p className="mt-0.5 text-xs text-white/60">MCQ sets</p></div>
            <div><p className="font-serif text-2xl font-bold sm:text-3xl">{loadingCategories || categoryLoadError ? "—" : allCounts.flashcards.toLocaleString()}</p><p className="mt-0.5 text-xs text-white/60">Flashcard sets</p></div>
          </div>
          {categoryLoadError && <p role="status" className="mt-2 text-xs text-white/65">Live catalogue totals are temporarily unavailable. Recently published resources remain available below.</p>}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-10 sm:pt-12" aria-labelledby="exam-time">
        <div className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Exam coming up?</p>
          <h2 id="exam-time" className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">Revise the way you will be examined</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Link to="/exam-revision" className="group rounded-2xl border border-border bg-card p-5 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Real past papers</p>
            <h3 className="mt-2 font-serif text-xl font-bold text-foreground">Revise by CAT</h3>
            <p className="mt-1 text-sm text-muted-foreground">CAT 1, CAT 2, CAT 3 and the end exam for your unit, set out for this semester.</p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-primary">Open <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
          </Link>
          <Link to="/contribute" className="group rounded-2xl border border-border bg-card p-5 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">Share and help</p>
            <h3 className="mt-2 font-serif text-xl font-bold text-foreground">Add a past paper</h3>
            <p className="mt-1 text-sm text-muted-foreground">Upload a PDF or Word file. We file it for everyone and never keep your file.</p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-primary">Add one <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
          </Link>
          <Link to="/anki-card-maker" className="group rounded-2xl border border-border bg-card p-5 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Free tool</p>
            <h3 className="mt-2 font-serif text-xl font-bold text-foreground">Anki Card Maker</h3>
            <p className="mt-1 text-sm text-muted-foreground">Turn lecture PDFs and slides into Anki flashcards automatically.</p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-primary">Get it <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
          </Link>
        </div>
      </section>

      {/* Year selection changes academic relevance, not assumed university affiliation. */}
      {homeYear && (
        <section className="mx-auto max-w-6xl px-5 py-10 sm:py-12" aria-labelledby="year-focus">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Selected academic year</p>
              <h2 id="year-focus" className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">Year {homeYear} resources</h2>
              <p className="mt-1 text-sm text-muted-foreground">Subjects and published learning materials for this year.</p>
            </div>
            <Link to={"/year/" + homeYear} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-90">All Year {homeYear} units <ArrowRight className="h-4 w-4" /></Link>
          </div>

          {(homeYear === 1 || homeYear === 2) && (
            <Link to={"/blog?year=Year%20" + homeYear + "&unit=" + encodeURIComponent("Year " + homeYear + ": Aponeurosis - Anatomy")} className="mt-6 flex items-center gap-4 rounded-xl border border-primary/30 bg-primary/5 p-4 transition-colors hover:bg-primary/10 sm:p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><BookMarked className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-xs font-bold uppercase tracking-wider text-primary">Featured anatomy resource</span><span className="mt-0.5 block font-semibold text-foreground">Aponeurosis image spot bank</span><span className="mt-0.5 block text-sm text-muted-foreground">Image-based revision with labelled structures and answers.</span></span>
              <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
            </Link>
          )}

          {homeYear === 3 && (
            <div className="mt-6 rounded-xl border border-primary/25 bg-primary/5 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary"><Microscope className="h-4 w-4" /> Year 3 focus</div>
              <p className="mt-1 font-serif text-xl font-bold text-foreground">Pathology, microbiology and pharmacology</p>
              <p className="mt-1 text-sm text-muted-foreground">Open the relevant subject collections and revision materials below.</p>
            </div>
          )}

          {loadingCategories ? (
            <div className="mt-5 h-28 animate-pulse rounded-xl bg-muted/40" />
          ) : selectedYearCategories.length > 0 ? (
            <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {selectedYearCategories.slice(0, 9).map((category) => (
                <Link key={category.name} to={"/blog?year=" + encodeURIComponent("Year " + homeYear) + "&unit=" + encodeURIComponent(category.name)} className="rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-primary/50 hover:bg-muted/40">
                  <span className="block font-semibold text-foreground">{getCategoryDisplayName(category.name)}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{category.articles} notes · {category.mcqs} MCQ sets · {category.flashcards} flashcard sets</span>
                </Link>
              ))}
            </div>
          ) : categoryLoadError ? (
            <p role="status" className="mt-5 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">Live subject counts are temporarily unavailable. Open the Year {homeYear} hub to browse its curriculum units and retry the resource catalogue later.</p>
          ) : (
            <p className="mt-5 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">The year hub contains the available units and resources for this year.</p>
          )}
          <div className="mt-5 flex flex-wrap gap-4 text-sm">
            <Link to={"/mcqs?year=Year%20" + homeYear} className="font-semibold text-primary hover:underline">Year {homeYear} MCQs</Link>
            <Link to={"/papers?year=" + homeYear} className="font-semibold text-primary hover:underline">Year {homeYear} past papers</Link>
            <Link to={"/flashcards?year=Year%20" + homeYear} className="font-semibold text-primary hover:underline">Year {homeYear} flashcards</Link>
          </div>
        </section>
      )}

      {/* Latest publications appear near the top, with all-years or selected-year filtering. */}
      <DeferredHomeSection minHeight={420}><RecentlyPublished className="mx-auto max-w-6xl px-5 py-9 sm:py-12" limit={10} year={homeYear ?? undefined} directNavigation /></DeferredHomeSection>

      {/* Six primary study destinations. */}
      <section className="mx-auto max-w-6xl px-5 py-9 sm:py-12" aria-labelledby="start-studying">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Study resources</p>
            <h2 id="start-studying" className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">What would you like to study?</h2>
          </div>
          <Link to="/blog" className="text-sm font-semibold text-primary hover:underline">Browse all notes <ArrowRight className="ml-1 inline h-4 w-4" /></Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {QUICK_LINKS.map((item) => (
            <Link key={item.to} to={item.to} className="group flex min-h-28 items-center gap-4 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/40 sm:p-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><item.icon className="h-6 w-6" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold text-foreground">{item.label}</span>
                <span className="mt-1 block text-sm leading-snug text-muted-foreground">{item.detail}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" aria-hidden />
            </Link>
          ))}
        </div>
      </section>

      {/* Private activity only: no welcome message, public profile name, score or timetable. */}
      <section className="mx-auto max-w-6xl px-5" aria-label="Recent study activity">
        <div className="grid gap-8 border-y border-border py-7 lg:grid-cols-2 lg:gap-10">
          <DeferredHomeSection minHeight={0}><ContinueReading year={homeYear ?? undefined} /></DeferredHomeSection>
          {user && <DeferredHomeSection minHeight={0}><MyDecksCard /></DeferredHomeSection>}
        </div>
      </section>
      {user && (
        <section className="mx-auto max-w-6xl px-5 pt-7" aria-label="Personal study tools">
          <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Your account</p>
                <h2 className="mt-1 font-serif text-lg font-bold text-foreground">Personal study tools</h2>
              </div>
              <Link to="/dashboard" className="text-sm font-semibold text-primary hover:underline">Open dashboard <ArrowRight className="ml-1 inline h-4 w-4" /></Link>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-sm">
              <Link to="/my-revision" className="font-semibold text-foreground hover:text-primary">My revision</Link>
              <Link to="/performance" className="font-semibold text-foreground hover:text-primary">Performance</Link>
              <Link to="/mistakes" className="font-semibold text-foreground hover:text-primary">Mistake review</Link>
              <Link to="/revision-planner" className="font-semibold text-foreground hover:text-primary">Revision planner</Link>
              <Link to="/study-map" className="font-semibold text-foreground hover:text-primary">Study map</Link>
              <Link to="/must-knows" className="font-semibold text-foreground hover:text-primary">Must-knows</Link>
              <Link to="/revision-pack" className="font-semibold text-foreground hover:text-primary">Revision pack</Link>
            </div>
          </div>
        </section>
      )}

      {/* All years remain visible when one year is selected. */}
      <section className="border-y border-border bg-muted/25" aria-labelledby="browse-years">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-12">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Browse the curriculum</p><h2 id="browse-years" className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">Explore by academic year</h2></div>
            <Link to="/blog" className="text-sm font-semibold text-primary hover:underline">All notes <ArrowRight className="ml-1 inline h-4 w-4" /></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {yearGroups.map((group) => (
              <Link key={group.year} to={"/year/" + group.year} className={"rounded-xl border bg-card p-4 transition-colors hover:border-primary/50 " + (homeYear === group.year ? "border-primary/60 ring-1 ring-primary/20" : "border-border")}>
                <div className="flex items-center justify-between gap-3"><span className="font-serif text-xl font-bold text-foreground">Year {group.year}</span>{homeYear === group.year && <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">Selected</span>}</div>
                <div className="mt-3 flex min-h-12 flex-wrap content-start gap-1.5">
                  {group.names.slice(0, 5).map((name) => <span key={name} className="rounded-md bg-muted px-2 py-1 text-[11px] text-muted-foreground">{name}</span>)}
                  {group.names.length > 5 && <span className="rounded-md bg-muted px-2 py-1 text-[11px] font-semibold text-muted-foreground">+{group.names.length - 5} more</span>}
                  {group.names.length === 0 && <span className="text-xs text-muted-foreground">Explore available resources</span>}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                  <span>{loadingCategories ? "Loading counts…" : categoryLoadError ? "Counts temporarily unavailable" : `${group.totals.notes} notes · ${group.totals.mcqs} MCQ sets`}</span><span className="font-bold text-primary">Open <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Daily recall, not a timetable or semester dashboard. */}
      <section className="mx-auto max-w-6xl px-5 py-10 sm:py-12" aria-labelledby="daily-revision">
        <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Keep learning</p><h2 id="daily-revision" className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">Daily revision</h2></div>
        <div className="grid gap-6 rounded-xl border border-border bg-card p-4 sm:p-6 lg:grid-cols-2">
          <DeferredHomeSection minHeight={80}><QuestionOfTheDay /></DeferredHomeSection>
          <DeferredHomeSection minHeight={80}><DrugOfTheDay /></DeferredHomeSection>
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          {user ? (
            <>
              <Link to="/flashcards/today" className="font-semibold text-primary hover:underline">Review today's flashcards</Link>
              <Link to="/daily/week" className="font-semibold text-primary hover:underline">Weekly review</Link>
              <Link to="/smart-practice" className="font-semibold text-primary hover:underline">Smart practice</Link>
            </>
          ) : (
            <>
              <Link to="/blog" className="font-semibold text-primary hover:underline">Browse study notes</Link>
              <Link to="/papers" className="font-semibold text-primary hover:underline">Browse assessments and past papers</Link>
            </>
          )}
        </div>
      </section>

      <section className="border-y border-border bg-muted/25">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-12">
          <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Beyond the basics</p><h2 className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">More ways to learn</h2></div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MORE_LINKS.map((item) => (
              <Link key={item.to} to={item.to} className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/50">
                <item.icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-foreground">{item.label}</span><span className="block text-xs text-muted-foreground">{item.detail}</span></span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </div>
      </section>


      <div className="mx-auto max-w-6xl px-5 py-6">
        <DeferredHomeSection minHeight={100}><ContestPromo /></DeferredHomeSection>
        <DeferredHomeSection minHeight={120}><FriendZoneTeaser title="Study with others" blurb="Challenge a friend, join a game or revise together using questions from the learning library." /></DeferredHomeSection>
      </div>

      {!user && <DeferredHomeSection minHeight={150}><CoursePicker /></DeferredHomeSection>}
      <DeferredHomeSection minHeight={160}><HomeStories /></DeferredHomeSection>

    </div>
  );
}
