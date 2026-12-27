import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, BarChart3, BookMarked, BookOpen, CalendarCheck, CalendarDays, ClipboardList, CloudUpload, Download, FileText,
  FlaskConical, Gamepad2, GraduationCap, Images, Layers, ListChecks, NotebookPen, PenLine, Pill, RotateCcw, Search, Sparkles,
  Stethoscope, Swords, Target, Timer, Trophy, Users, type LucideIcon,
} from "lucide-react";
import { useScopedYear } from "@/hooks/useMyYear";
import { canonicalUnit, examUnit } from "@/lib/examMeta";
import { useAuth } from "@/hooks/useAuth";
import { getAllCategories } from "@/lib/store";
import { updateMetaTags } from "@/lib/seo";
import { unitsOfYear, type CategoryCount } from "@/lib/unitGroups";
import UnitPhotoTile from "@/components/UnitPhotoTile";
import { photosOnce } from "@/components/UnitTile";
import { cn } from "@/lib/utils";
import { openAI } from "@/lib/aiEvents";

const ContinueReading = lazy(() => import("@/components/ContinueReading"));
const MyDecksCard = lazy(() => import("@/components/MyDecksCard"));
const QuestionOfTheDay = lazy(() => import("@/components/QuestionOfTheDay"));
const DrugOfTheDay = lazy(() => import("@/components/DrugOfTheDay"));
const HomeLatest = lazy(() => import("@/components/HomeLatest"));
const HomeWrap = lazy(() => import("@/components/HomeWrap"));
const HomeNews = lazy(() => import("@/components/HomeNews"));
const HomeStories = lazy(() => import("@/components/HomeStories"));
const ContestPromo = lazy(() => import("@/components/ContestPromo"));
const FriendZoneTeaser = lazy(() => import("@/components/FriendZoneTeaser"));
const CoursePicker = lazy(() => import("@/components/CoursePicker"));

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

type Tool = { to: string; label: string; detail: string; icon: LucideIcon };

/** Everything the site can do, by what a student is trying to get done. */
const FEATURES: { title: string; tools: Tool[] }[] = [
  { title: "Learn", tools: [
    { to: "/blog", label: "Study notes", detail: "Every unit, year by year", icon: BookOpen },
    { to: "/topics", label: "Topics A–Z", detail: "One page per condition or drug", icon: Layers },
    { to: "/pharmacology", label: "Pharmacology", detail: "Drug cards and a drug quiz", icon: Pill },
    { to: "/books", label: "Books", detail: "Textbooks by year and subject", icon: BookMarked },
    { to: "/course-outlines", label: "Course outlines", detail: "What each unit expects of you", icon: ClipboardList },
    { to: "/new-notes", label: "New notes", detail: "The latest notes published", icon: NotebookPen },
  ] },
  { title: "Practise", tools: [
    { to: "/mcqs", label: "MCQ banks", detail: "An explanation on every answer", icon: ListChecks },
    { to: "/papers", label: "Past papers", detail: "CATs and end-of-semester exams", icon: FileText },
    { to: "/exams", label: "Timed exams", detail: "Sit a full paper against the clock", icon: Timer },
    { to: "/essays", label: "Essays and SAQs", detail: "Written questions, model answers", icon: PenLine },
    { to: "/flashcards", label: "Flashcards", detail: "Cards that come back when due", icon: GraduationCap },
    { to: "/clinical", label: "Clinical cases", detail: "Patients to work through", icon: Stethoscope },
    { to: "/clinical/osce-2019", label: "OSCE bank", detail: "Stations with mark schemes", icon: FlaskConical },
    { to: "/clinical/osce-stations", label: "Image stations", detail: "X-rays, ECGs and spot tests", icon: Images },
  ] },
  { title: "Plan and track", tools: [
    { to: "/exam-revision", label: "Revise by CAT", detail: "CAT 1, 2, 3 and the end exam", icon: Target },
    { to: "/revision-planner", label: "Revision planner", detail: "A day-by-day plan to your exam", icon: CalendarCheck },
    { to: "/timetable", label: "Timetable", detail: "Classes for your year and group", icon: CalendarDays },
    { to: "/performance", label: "My performance", detail: "Your strong and weak units", icon: BarChart3 },
    { to: "/mistakes", label: "My mistakes", detail: "Every question you got wrong", icon: RotateCcw },
    { to: "/recent", label: "Recently added", detail: "What is new on the site", icon: Sparkles },
  ] },
  { title: "Together", tools: [
    { to: "/friend-zone", label: "Friend Zone", detail: "Race friends on real questions", icon: Swords },
    { to: "/contests", label: "Contests", detail: "Compete for your university", icon: Trophy },
    { to: "/games", label: "Study games", detail: "Short games on your units", icon: Gamepad2 },
    { to: "/stories", label: "Student stories", detail: "Life in medical school", icon: Users },
    { to: "/contribute", label: "Upload a paper", detail: "Share yours, unlock answers", icon: CloudUpload },
    { to: "/research", label: "Research hub", detail: "Help with your proposal", icon: FlaskConical },
  ] },
];

const YEARS = [1, 2, 3, 4, 5, 6];
const H2 = "font-serif text-2xl font-bold tracking-tight sm:text-3xl";

export default function Index() {
  const { year: homeYear } = useScopedYear();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<CategoryCount[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoryLoadError, setCategoryLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [pickedYear, setPickedYear] = useState<number | null>(null);
  const year = pickedYear ?? homeYear ?? 4;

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

  const units = useMemo(() => unitsOfYear(categories, year), [categories, year]);
  const photos = useMemo(() => photosOnce(units.slice(0, 8).map((u) => u.name)), [units]);
  const allCounts = categories.reduce((sum, category) => ({
    notes: sum.notes + category.articles,
    mcqs: sum.mcqs + category.mcqs,
    flashcards: sum.flashcards + category.flashcards,
  }), { notes: 0, mcqs: 0, flashcards: 0 });
  const haveCounts = !loadingCategories && !categoryLoadError && allCounts.notes + allCounts.mcqs + allCounts.flashcards > 0;
  const yearParam = encodeURIComponent("Year " + year);

  return (
    <div className="min-h-dvh bg-background">
      <section className="bg-[hsl(var(--ink))] text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 pb-12 pt-10 sm:pb-16 sm:pt-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-14">
          <div>
            <h1 className="font-serif text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-6xl">
              Learn it.<br />Practise it.<br /><span className="text-[hsl(var(--highlight))]">Remember it.</span>
            </h1>
            <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-white/80">Notes, question banks, past papers and flashcards for medical students, sorted by your year and unit.</p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                navigate(user ? (query.trim() ? "/search?q=" + encodeURIComponent(query.trim()) : "/search") : (query.trim() ? "/blog?q=" + encodeURIComponent(query.trim()) : "/blog"));
              }}
              role="search"
              className="mt-7 flex h-14 max-w-xl items-center rounded-xl bg-white focus-within:ring-2 focus-within:ring-[hsl(var(--highlight))]"
            >
              <Search className="ml-4 h-5 w-5 shrink-0 text-slate-500" aria-hidden />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a topic, drug or question" aria-label="Search learning resources" className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] text-slate-900 placeholder:text-slate-500 focus:outline-none" />
              <button type="submit" className="mr-1.5 h-11 rounded-lg bg-[hsl(var(--highlight))] px-5 text-sm font-bold text-slate-900 hover:brightness-105">Search</button>
            </form>
            {haveCounts && (
              <dl className="mt-8 flex flex-wrap gap-x-9 gap-y-3">
                {([["notes", allCounts.notes, "/blog"], ["MCQ sets", allCounts.mcqs, "/mcqs"], ["flashcard sets", allCounts.flashcards, "/flashcards"]] as const).map(([label, n, to]) => (
                  <Link key={label} to={to} className="group flex flex-col-reverse"><dt className="text-sm text-white/70 group-hover:text-white group-hover:underline">{label}</dt><dd className="font-serif text-2xl font-bold tabular-nums">{n.toLocaleString()}</dd></Link>
                ))}
              </dl>
            )}
          </div>
          <div className="relative flex flex-col justify-center">
            <div className="rounded-xl bg-background p-5 text-foreground shadow-xl empty:hidden">
            <Suspense fallback={<div aria-hidden className="h-72 animate-pulse rounded-xl bg-muted" />}><QuestionOfTheDay /></Suspense>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-10 sm:pt-14" aria-labelledby="home-units">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <h2 id="home-units" className={H2}>Pick up your unit</h2>
          <div className="flex w-full rounded-lg bg-muted p-1 sm:w-auto" role="group" aria-label="Choose your year">
            {YEARS.map((y) => (
              <button key={y} type="button" aria-pressed={year === y} onClick={() => setPickedYear(y)} className={cn("h-9 flex-1 rounded-md text-sm font-semibold transition-colors sm:flex-none sm:px-4", year === y ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}><span className="hidden sm:inline">Year </span>{y}</button>
            ))}
          </div>
        </div>
        {loadingCategories ? (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[4/3] animate-pulse rounded-xl bg-muted" />)}</div>
        ) : units.length > 0 ? (
          <>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {units.slice(0, 8).map((u) => (
                <UnitPhotoTile key={u.key} name={u.name} photo={photos.get(u.name)} to={`/blog?year=${yearParam}&unit=${encodeURIComponent(u.category)}`} detail={[u.articles && `${u.articles} notes`, u.mcqs && `${u.mcqs} MCQ sets`].filter(Boolean).join(", ") || `${u.flashcards} flashcard sets`} />
              ))}
            </div>
            {units.length > 8 && <p className="mt-4 text-sm leading-7 text-muted-foreground">Also in Year {year}: {units.slice(8, 20).map((u, i) => <span key={u.key}>{i > 0 && ", "}<Link to={`/blog?year=${yearParam}&unit=${encodeURIComponent(u.category)}`} className="font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline">{u.name}</Link></span>)}</p>}
          </>
        ) : (
          <p className="mt-5 text-sm text-muted-foreground">{categoryLoadError ? "The unit list could not be loaded just now. " : `Units for Year ${year} are on the way. `}<Link to={"/year/" + year} className="font-semibold text-primary hover:underline">Open the Year {year} page</Link></p>
        )}
        <nav aria-label={`Year ${year} shortcuts`} className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-4 text-sm font-semibold">
          {[["Year page", "/year/" + year], ["All notes", "/blog?year=" + yearParam], ["MCQs", "/mcqs?year=" + yearParam], ["Past papers", "/papers?year=" + year], ["Flashcards", "/flashcards?year=" + yearParam], ["Timetable", "/timetable/year-" + year], ["Books", "/books/year-" + year]].map(([label, to]) => <Link key={label} to={to} className="text-primary hover:underline">{label}</Link>)}
        </nav>
      </section>

      <section className="mx-auto max-w-6xl px-5" aria-label="Recent study activity">
        <div className="grid gap-8 empty:hidden lg:grid-cols-2 lg:gap-12 [&:has(section)]:pt-12">
          <DeferredHomeSection minHeight={0}><ContinueReading year={homeYear ?? undefined} /></DeferredHomeSection>
          {user && <DeferredHomeSection minHeight={0}><MyDecksCard /></DeferredHomeSection>}
        </div>
      </section>

      <DeferredHomeSection minHeight={0}><HomeWrap /></DeferredHomeSection>
      <DeferredHomeSection minHeight={420}><HomeLatest year={year} /></DeferredHomeSection>
      <DeferredHomeSection minHeight={0}><HomeNews /></DeferredHomeSection>

      <section className="mx-auto mt-14 max-w-6xl px-5 sm:mt-20" aria-labelledby="exam-season">
        <div className="overflow-hidden rounded-2xl bg-[hsl(var(--ink))] text-white lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="p-6 sm:p-9">
            <h2 id="exam-season" className={H2}>Revise for the exam you are about to sit</h2>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-white/75">Real papers laid out as CAT 1, CAT 2, CAT 3 and the end-of-semester exam, with the MCQs and written questions together.</p>
            <ul className="mt-5 grid gap-x-8 sm:grid-cols-2">
              {units.slice(0, 6).map((u) => (
                <li key={u.key}><Link to={"/exam-revision?year=" + year + "&unit=" + encodeURIComponent(canonicalUnit(examUnit(u.category))) + "&sem=all"} className="group flex items-center justify-between gap-3 border-b border-white/15 py-3 text-[15px] font-semibold hover:text-[hsl(var(--highlight))]">{u.name}<ArrowRight className="h-4 w-4 shrink-0 text-white/40 transition-transform group-hover:translate-x-0.5" aria-hidden /></Link></li>
              ))}
            </ul>
            <Link to={"/exam-revision?year=" + year + "&sem=all"} className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-[hsl(var(--highlight))] px-5 text-sm font-bold text-slate-900 hover:brightness-105">Open Year {year} revision</Link>
          </div>
          <div className="border-t border-white/10 bg-white/[0.06] p-6 sm:p-9 lg:border-l lg:border-t-0">
            <CloudUpload className="h-8 w-8 text-[hsl(var(--highlight))]" aria-hidden />
            <h3 className="mt-3 font-serif text-xl font-bold">Have a paper we don't?</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-white/75">Upload a CAT or past paper as a PDF or photos. It becomes questions with answers, and it unlocks more answers for you.</p>
            <Link to="/contribute" className="mt-5 inline-flex h-11 items-center rounded-lg border border-white/30 px-5 text-sm font-bold hover:bg-white/10">Upload a paper</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-14 sm:pt-20" aria-labelledby="home-features">
        <h2 id="home-features" className={H2}>Everything you can do here</h2>
        <div className="mt-6 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((group) => (
            <div key={group.title}>
              <h3 className="border-b-2 border-foreground pb-2 text-[15px] font-bold">{group.title}</h3>
              <ul className="mt-1.5">
                {group.tools.map((t) => (
                  <li key={t.to}><Link to={t.to} className="group -mx-2 flex items-start gap-3 rounded-lg px-2 py-2.5 hover:bg-muted">
                    <t.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0"><span className="block text-[15px] font-semibold leading-tight">{t.label}</span><span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{t.detail}</span></span>
                  </Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-5 pt-14 sm:pt-20 lg:grid-cols-3" aria-label="Study tools">
        <div className="rounded-2xl border border-border bg-card p-6"><DeferredHomeSection minHeight={200}><DrugOfTheDay /></DeferredHomeSection></div>
        <div className="flex flex-col rounded-2xl bg-primary/10 p-6">
          <Download className="h-7 w-7 text-primary" aria-hidden />
          <h2 className="mt-3 font-serif text-2xl font-bold">Anki Card Maker</h2>
          <p className="mt-2 flex-1 text-[15px] leading-relaxed text-foreground/80">A free Windows app that turns your lecture slides and notes into Anki cards.</p>
          <Link to="/anki-card-maker" className="mt-5 inline-flex h-11 items-center self-start rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:opacity-90">Get the app</Link>
        </div>
        <div className="flex flex-col rounded-2xl bg-[hsl(var(--highlight)/0.14)] p-6">
          <Sparkles className="h-7 w-7 text-[hsl(var(--highlight))]" aria-hidden />
          <h2 className="mt-3 font-serif text-2xl font-bold">Ask Ompath AI</h2>
          <p className="mt-2 flex-1 text-[15px] leading-relaxed text-foreground/80">Stuck on something? Ask it to explain a topic, a drug or a question the way an examiner wants it.</p>
          <button type="button" onClick={() => openAI("")} className="mt-5 inline-flex h-11 items-center self-start rounded-lg bg-foreground px-5 text-sm font-bold text-background hover:opacity-90">Ask a question</button>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5 pt-10">
        <DeferredHomeSection minHeight={0}><ContestPromo /></DeferredHomeSection>
        <DeferredHomeSection minHeight={120}><FriendZoneTeaser title="Study with others" blurb="Challenge a friend, join a game or revise together using questions from the learning library." /></DeferredHomeSection>
      </div>

      {!user && <DeferredHomeSection minHeight={150}><CoursePicker /></DeferredHomeSection>}
      <DeferredHomeSection minHeight={160}><HomeStories /></DeferredHomeSection>
    </div>
  );
}
