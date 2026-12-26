import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, Download, BookOpen, BookMarked, BriefcaseMedical, CalendarDays,
  ClipboardList, FileText, FlaskConical, GraduationCap, Library,
  ListChecks, Microscope, Pill, Search, Stethoscope,
} from "lucide-react";
import { useScopedYear } from "@/hooks/useMyYear";
import { canonicalUnit, examUnit } from "@/lib/examMeta";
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

const TOOLS = [
  { to: "/blog", label: "Study notes", detail: "Clear notes for every unit", icon: BookOpen },
  { to: "/mcqs", label: "MCQ banks", detail: "Practise with instant answers", icon: ListChecks },
  { to: "/exam-revision", label: "Revise by CAT", detail: "CAT 1, 2, 3 and the end exam", icon: ClipboardList },
  { to: "/papers", label: "Past papers", detail: "Every paper in one library", icon: FileText },
  { to: "/flashcards", label: "Flashcards", detail: "Active recall, spaced", icon: GraduationCap },
  { to: "/exams", label: "Timed exams", detail: "Sit a full practice paper", icon: CalendarDays },
  { to: "/clinical", label: "Clinical & OSCE", detail: "Cases and stations", icon: Stethoscope },
  { to: "/anki-card-maker", label: "Anki Card Maker", detail: "Free: lectures to cards", icon: Download },
];

const MORE = [
  { to: "/topics", label: "Topics A–Z" }, { to: "/essays", label: "Essays & SAQs" }, { to: "/pharmacology", label: "Pharmacology" }, { to: "/daily", label: "Daily learning" },
  { to: "/clinical/osce-2019", label: "OSCE bank" }, { to: "/clinical/osce-stations", label: "Image stations" }, { to: "/games", label: "Study games" }, { to: "/contests", label: "Contests" },
  { to: "/research", label: "Research hub" }, { to: "/books", label: "Books" }, { to: "/course-outlines", label: "Course outlines" }, { to: "/new-notes", label: "New notes" },
  { to: "/recent", label: "Recently added" }, { to: "/contribute", label: "Add a past paper" }, { to: "/stories", label: "Student stories" },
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

  const haveCounts = !loadingCategories && !categoryLoadError && allCounts.notes + allCounts.mcqs + allCounts.flashcards > 0;
  const heading = (kicker: string, title: string, id: string, link?: ReactNode) => (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">{kicker}</p><h2 id={id} className="mt-1 font-serif text-2xl font-bold tracking-tight text-foreground sm:text-[28px]">{title}</h2></div>
      {link}
    </div>
  );
  return (
    <div className="min-h-dvh bg-background">
      <section className="relative overflow-hidden bg-[hsl(var(--ink))] text-white">
        <div className="mx-auto max-w-6xl px-5 pb-9 pt-10 sm:pb-12 sm:pt-14">
          <div className="max-w-3xl">
            <h1 className="font-serif text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl">
              Learn it. Practise it. <span className="whitespace-nowrap text-[hsl(var(--highlight))]">Remember it.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-white/75">Notes, question banks, past papers and flashcards for medical students, in one place.</p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                navigate(user ? (query.trim() ? "/search?q=" + encodeURIComponent(query.trim()) : "/search") : (query.trim() ? "/blog?q=" + encodeURIComponent(query.trim()) : "/blog"));
              }}
              role="search"
              className="mt-6 flex min-h-14 max-w-2xl overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-white/20 focus-within:ring-2 focus-within:ring-[hsl(var(--highlight))]"
            >
              <span className="flex items-center pl-4 text-slate-500"><Search className="h-5 w-5" aria-hidden /></span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search any topic, drug or question" aria-label="Search learning resources" className="min-w-0 flex-1 bg-transparent px-3 py-3.5 text-[15px] text-slate-900 placeholder:text-slate-500 focus:outline-none" />
              <button type="submit" className="m-1 inline-flex items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:opacity-90">Search <ArrowRight className="h-4 w-4" aria-hidden /></button>
            </form>
            <nav aria-label="Choose your year" className="mt-5 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-sm text-white/60">Your year</span>
              {[1, 2, 3, 4, 5, 6].map((y) => (
                <Link key={y} to={"/year/" + y} className={"flex h-9 min-w-9 items-center justify-center rounded-full px-3 text-sm font-bold transition " + (homeYear === y ? "bg-[hsl(var(--highlight))] text-slate-900" : "bg-white/10 text-white hover:bg-white/20")}>{y}</Link>
              ))}
            </nav>
            {haveCounts && (
              <p className="mt-5 text-sm text-white/60">
                <span className="font-semibold text-white">{allCounts.notes.toLocaleString()}</span> notes · <span className="font-semibold text-white">{allCounts.mcqs.toLocaleString()}</span> MCQ sets · <span className="font-semibold text-white">{allCounts.flashcards.toLocaleString()}</span> flashcard sets
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-10 sm:pt-12" aria-labelledby="tools">
        {heading("Everything in one place", "Start studying", "tools")}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {TOOLS.map((item) => (
            <Link key={item.to} to={item.to} className="group rounded-xl border border-border bg-card p-4 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><item.icon className="h-5 w-5" aria-hidden /></span>
              <span className="mt-3 block text-[15px] font-bold text-foreground">{item.label}</span>
              <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{item.detail}</span>
            </Link>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {MORE.map(({ to, label }) => <Link key={to} to={to} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground transition hover:border-primary hover:text-primary">{label}</Link>)}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-10 sm:pt-12" aria-labelledby="exam-season">
        <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Exam revision</p>
          <h2 id="exam-season" className="mt-1 font-serif text-2xl font-bold">Every CAT and exam, unit by unit</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Real past papers laid out as CAT 1, CAT 2, CAT 3 and the end-of-semester exam, with MCQs and written questions together. Updated whenever a paper is added.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to={"/exam-revision?year=" + (homeYear || 4) + "&sem=all"} className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">Open Year {homeYear || 4} revision</Link>
            {selectedYearCategories.slice(0, 6).map((category) => (
              <Link key={category.name} to={"/exam-revision?year=" + (homeYear || 4) + "&unit=" + encodeURIComponent(canonicalUnit(examUnit(category.name))) + "&sem=all"} className="rounded-full border border-border bg-card px-3 py-2 text-sm font-semibold hover:border-primary">{getCategoryDisplayName(category.name)}</Link>
            ))}
            <Link to="/contribute" className="rounded-full border border-dashed border-primary/50 px-3 py-2 text-sm font-semibold text-primary">Have a paper? Upload it</Link>
          </div>
        </div>
      </section>

      {homeYear && (
        <section className="mx-auto max-w-6xl px-5 pt-10 sm:pt-12" aria-labelledby="year-focus">
          {heading("Your selected year", "Year " + homeYear + " units", "year-focus", <Link to={"/year/" + homeYear} className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">All Year {homeYear} units <ArrowRight className="h-4 w-4" /></Link>)}
          {loadingCategories ? (
            <div className="h-28 animate-pulse rounded-xl bg-muted/40" />
          ) : selectedYearCategories.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {selectedYearCategories.slice(0, 9).map((category) => (
                <Link key={category.name} to={"/blog?year=" + encodeURIComponent("Year " + homeYear) + "&unit=" + encodeURIComponent(category.name)} className="rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-primary/50">
                  <span className="block font-semibold text-foreground">{getCategoryDisplayName(category.name)}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{category.articles} notes · {category.mcqs} MCQ sets · {category.flashcards} flashcard sets</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">Open the Year {homeYear} page to browse its units.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-4 text-sm">
            <Link to={"/mcqs?year=Year%20" + homeYear} className="font-semibold text-primary hover:underline">Year {homeYear} MCQs</Link>
            <Link to={"/papers?year=" + homeYear} className="font-semibold text-primary hover:underline">Year {homeYear} past papers</Link>
            <Link to={"/flashcards?year=Year%20" + homeYear} className="font-semibold text-primary hover:underline">Year {homeYear} flashcards</Link>
          </div>
        </section>
      )}

      <DeferredHomeSection minHeight={420}><RecentlyPublished className="mx-auto max-w-6xl px-5 py-10 sm:py-12" limit={6} year={homeYear ?? undefined} directNavigation /></DeferredHomeSection>

      <section className="mx-auto max-w-6xl px-5" aria-label="Recent study activity">
        <div className="grid gap-8 empty:hidden lg:grid-cols-2 lg:gap-10">
          <DeferredHomeSection minHeight={0}><ContinueReading year={homeYear ?? undefined} /></DeferredHomeSection>
          {user && <DeferredHomeSection minHeight={0}><MyDecksCard /></DeferredHomeSection>}
        </div>
      </section>

      <section className="border-y border-border bg-muted/25" aria-labelledby="browse-years">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-12">
          {heading("Browse the curriculum", "Explore by year", "browse-years")}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {yearGroups.map((group) => (
              <Link key={group.year} to={"/year/" + group.year} className={"group rounded-xl border bg-card p-4 transition hover:-translate-y-0.5 hover:border-primary/50 " + (homeYear === group.year ? "border-primary/60 ring-1 ring-primary/20" : "border-border")}>
                <span className="font-serif text-3xl font-bold text-foreground">{group.year}</span>
                <span className="mt-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Year</span>
                <span className="mt-3 block min-h-4 text-xs text-muted-foreground">{haveCounts && group.totals.notes + group.totals.mcqs > 0 ? group.totals.notes + " notes · " + group.totals.mcqs + " MCQs" : group.names.length ? group.names.length + " units" : ""}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-10 sm:py-12" aria-labelledby="daily-revision">
        {heading("Five minutes a day", "Daily revision", "daily-revision")}
        <div className="grid gap-6 rounded-xl border border-border bg-card p-4 sm:p-6 lg:grid-cols-2">
          <DeferredHomeSection minHeight={80}><QuestionOfTheDay /></DeferredHomeSection>
          <DeferredHomeSection minHeight={80}><DrugOfTheDay /></DeferredHomeSection>
        </div>
        {user && (
          <div className="mt-4 flex flex-wrap gap-4 text-sm">
            <Link to="/flashcards/today" className="font-semibold text-primary hover:underline">Review today's flashcards</Link>
            <Link to="/daily/week" className="font-semibold text-primary hover:underline">Weekly review</Link>
            <Link to="/smart-practice" className="font-semibold text-primary hover:underline">Smart practice</Link>
            <Link to="/dashboard" className="font-semibold text-primary hover:underline">Dashboard</Link>
          </div>
        )}
      </section>

      <div className="mx-auto max-w-6xl px-5 pb-6">
        <DeferredHomeSection minHeight={100}><ContestPromo /></DeferredHomeSection>
        <DeferredHomeSection minHeight={120}><FriendZoneTeaser title="Study with others" blurb="Challenge a friend, join a game or revise together using questions from the learning library." /></DeferredHomeSection>
      </div>

      {!user && <DeferredHomeSection minHeight={150}><CoursePicker /></DeferredHomeSection>}
      <DeferredHomeSection minHeight={160}><HomeStories /></DeferredHomeSection>
    </div>
  );
}
