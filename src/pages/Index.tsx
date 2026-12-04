import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity, ArrowRight, BookOpen, BookMarked, Brain, BriefcaseMedical, CalendarDays,
  ClipboardCheck, ClipboardList, FileText, FlaskConical, GraduationCap, Library,
  ListChecks, LockKeyhole, Microscope, Pill, ScanLine, Search, Stethoscope,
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
const RecentNotes = lazy(() => import("@/components/RecentNotes"));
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

type HomeLink = { to: string; label: string; detail: string; icon: typeof BookOpen; access?: string };

const QUICK_LINKS: HomeLink[] = [
  { to: "/blog", label: "Study notes", detail: "Topic explanations and revision notes", icon: BookOpen, access: "Open to guests" },
  { to: "/mcqs", label: "MCQ banks", detail: "Browse question sets; sign-in is needed to attempt a set", icon: ListChecks, access: "Browse as guest" },
  { to: "/papers", label: "Past papers", detail: "CATs, end-of-semester papers and model answers", icon: FileText, access: "Sign-in required" },
  { to: "/flashcards", label: "Flashcards", detail: "Active recall and spaced repetition", icon: GraduationCap, access: "Sign-in required" },
  { to: "/exams", label: "Timed exams", detail: "Attempt full-length practice papers under timed conditions", icon: ClipboardList, access: "Sign-in required" },
  { to: "/essays", label: "Essays & SAQs", detail: "Structured written questions and model answers", icon: FileText, access: "Open to guests" },
  { to: "/topics", label: "Topics A–Z", detail: "Find a subject, clinical topic or revision guide", icon: Library, access: "Open to guests" },
];

const MORE_LINKS: HomeLink[] = [
  { to: "/pharmacology", label: "Pharmacology", detail: "Drug cards, mechanisms, cautions and practice", icon: Pill, access: "Open to guests" },
  { to: "/daily", label: "Daily learning", detail: "Daily dose and weekly review", icon: CalendarDays, access: "Sign-in required" },
  { to: "/research", label: "Research hub", detail: "Research methods, proposal writing and academic support", icon: FlaskConical, access: "Open to guests" },
  { to: "/books", label: "Books and references", detail: "Browse textbooks, summaries, ward guides and cases", icon: BookMarked, access: "Student access" },
  { to: "/course-outlines", label: "Course outlines", detail: "Browse available course structures and units", icon: Library, access: "Open to guests" },
  { to: "/new-notes", label: "New notes", detail: "Recently published explanations and learning material", icon: BookOpen, access: "Open to guests" },
  { to: "/recent", label: "Recently added", detail: "See the latest additions to the site", icon: Activity, access: "Open to guests" },
  { to: "/contests", label: "Mega contests", detail: "Browse competitions, rounds and leaderboards", icon: ClipboardCheck, access: "Open to guests" },
  { to: "/games", label: "Study games", detail: "Short learning games and challenges", icon: Brain, access: "Open to guests" },
  { to: "/stories", label: "Student stories", detail: "Experiences and advice from other students", icon: BookMarked, access: "Open to guests" },
];

const GUEST_LINKS: HomeLink[] = [
  { to: "/blog", label: "Read study notes", detail: "Browse topic explanations and revision articles", icon: BookOpen },
  { to: "/mcqs", label: "Explore MCQ banks", detail: "Preview available question sets", icon: ListChecks },
  { to: "/essays", label: "Read essays and SAQs", detail: "Review structured written answers", icon: FileText },
  { to: "/topics", label: "Browse Topics A–Z", detail: "Search the topic directory", icon: Library },
  { to: "/pharmacology", label: "Open pharmacology", detail: "Explore drug cards and mechanisms", icon: Pill },
  { to: "/course-outlines", label: "View course outlines", detail: "See the outlines currently published", icon: ClipboardCheck },
  { to: "/research", label: "Use the research hub", detail: "Explore research methods and proposal guides", icon: FlaskConical },
  { to: "/new-notes", label: "See new notes", detail: "Find recently published study material", icon: Activity },
];

const MEMBER_LINKS: HomeLink[] = [
  { to: "/papers", label: "Past-paper practice", detail: "Open the full past-paper catalogue", icon: FileText },
  { to: "/flashcards", label: "Flashcard study", detail: "Use the card library and spaced repetition", icon: GraduationCap },
  { to: "/exams", label: "Timed examination practice", detail: "Sit full-length practice papers", icon: ClipboardList },
  { to: "/clinical", label: "Clinical case simulator", detail: "Work through histories, examination, differentials and management", icon: Stethoscope },
  { to: "/clinical/osce", label: "OSCE circuit", detail: "Practise a six-station timed circuit", icon: BriefcaseMedical },
  { to: "/daily", label: "Daily dose and weekly review", detail: "Build a regular recall habit", icon: CalendarDays },
  { to: "/study-map", label: "Study map", detail: "Connect anatomy, physiology and pathology", icon: Activity },
  { to: "/ai", label: "Ompath AI", detail: "Ask questions using the site's study material", icon: Brain },
];

const CLINICAL_LINKS: HomeLink[] = [
  { to: "/clinical", label: "Clinical case simulator", detail: "Patient cases, ward rounds, differentials, investigations and management", icon: Stethoscope },
  { to: "/clinical/osce-2019", label: "Internal Medicine OSCE bank · 2019", detail: "34 stations and 110 questions, including clinical images, ECGs and model answers", icon: ClipboardCheck },
  { to: "/clinical/osce-stations", label: "Photo and imaging OSCE stations", detail: "Seven stations and 27 questions with images and model answers", icon: ScanLine },
  { to: "/clinical/osce", label: "Timed OSCE circuit", detail: "Six timed stations back to back, with clinical skills practice", icon: ClipboardCheck },
];

const YEAR_SPOTLIGHTS: Record<number, { kicker: string; title: string; description: string; resources: HomeLink[]; note?: string }> = {
  1: {
    kicker: "Foundation sciences",
    title: "Build the basic medical sciences",
    description: "The Year 1 catalogue is strongest in anatomy, physiology, biochemistry and behavioural sciences.",
    resources: [
      { to: "/library/year-1", label: "Year 1 course library", detail: "2,866 indexed files across the Year 1 library; use subject folders to narrow the collection", icon: Library },
      { to: "/blog?year=Year%201", label: "Year 1 study notes", detail: "Open the notes and articles tagged to Year 1", icon: BookOpen },
      { to: "/mcqs?year=Year%201", label: "Year 1 MCQ catalogue", detail: "Browse questions tagged to this year", icon: ListChecks },
      { to: "/blog?year=Year%201&unit=Year%201%3A%20Aponeurosis%20-%20Anatomy", label: "Anatomy image spot bank", detail: "Shared Year 1 and Year 2 visual anatomy revision", icon: ScanLine },
    ],
  },
  2: {
    kicker: "Integrated basic sciences",
    title: "Connect physiology, microbiology and disease",
    description: "The Year 2 library covers biochemistry, immunology, microbiology, physiology and epidemiology, alongside anatomy and communication skills.",
    resources: [
      { to: "/library/year-2", label: "Year 2 course library", detail: "357 indexed files arranged by subject", icon: Library },
      { to: "/blog?year=Year%202", label: "Year 2 study notes", detail: "Browse published Year 2 notes and topic explanations", icon: BookOpen },
      { to: "/mcqs?year=Year%202", label: "Year 2 MCQ catalogue", detail: "Browse questions tagged to this year", icon: ListChecks },
      { to: "/blog?year=Year%202&unit=Year%202%3A%20Aponeurosis%20-%20Anatomy", label: "Anatomy image spot bank", detail: "Shared Year 1 and Year 2 visual anatomy revision", icon: ScanLine },
    ],
  },
  3: {
    kicker: "Pathology and therapeutics",
    title: "Prioritise pathology, microbiology and pharmacology",
    description: "Year 3 has 1,034 indexed library files and six published course outlines spanning pathology, haematology, immunopathology, virology and basic pharmacology.",
    resources: [
      { to: "/library/year-3", label: "Year 3 course library", detail: "1,034 indexed files across the Year 3 subject folders", icon: Library },
      { to: "/course-outlines/year-3", label: "Year 3 course outlines", detail: "Six published outlines for the Year 3 units currently mapped", icon: ClipboardCheck },
      { to: "/exams?year=Year%203", label: "Year 3 exam centre", detail: "Timed tests and examination practice for this year", icon: GraduationCap, access: "Sign-in required" },
      { to: "/blog?year=Year%203", label: "Year 3 notes and revision", detail: "Browse pathology, microbiology and pharmacology material", icon: BookOpen },
    ],
  },
  4: {
    kicker: "Junior clinical clerkship",
    title: "Move from theory to clinical decisions",
    description: "Year 4 has 795 indexed library files, six published course outlines and an extensive clinical-notes collection across the main clerkship areas.",
    resources: [
      { to: "/library/year-4", label: "Year 4 course library", detail: "Internal Medicine, Obstetrics & Gynaecology, Paediatrics, Surgery, Clinical Pharmacology, Psychiatry and Radiology", icon: Library },
      { to: "/course-outlines/year-4", label: "Year 4 course outlines", detail: "Six published clerkship and pharmacology outlines", icon: ClipboardCheck },
      { to: "/imed", label: "Internal Medicine system guide", detail: "System-by-system learning and revision", icon: Stethoscope },
      { to: "/pharmacology", label: "Clinical pharmacology", detail: "Drug cards, mechanisms, cautions and practice", icon: Pill },
      { to: "/clinical", label: "Clinical cases and ward rounds", detail: "Practise clinical reasoning across the available rotations", icon: BriefcaseMedical, access: "Sign-in required" },
      { to: "/clinical/osce-2019", label: "Internal Medicine OSCE bank", detail: "34 stations and 110 questions", icon: ClipboardCheck, access: "Sign-in required" },
    ],
  },
  5: {
    kicker: "Senior clinical preparation",
    title: "Find the clinical and spot-case practice already on the site",
    description: "Use the shared clinical-practice resources alongside the material assigned by your own programme.",
    resources: [
      { to: "/blog/year-4-radiology-spot-cases-5th-year-iv", label: "Radiology spot cases · 5th-year IV", detail: "A published 5th-year IV spot-case pack with linked essay and MCQ practice; the site currently indexes it under Year 4", icon: ScanLine },
      { to: "/clinical/osce-2019", label: "Internal Medicine OSCE bank", detail: "34 stations and 110 questions with images and model answers", icon: ClipboardCheck, access: "Sign-in required" },
      { to: "/clinical/osce-stations", label: "Photo and imaging stations", detail: "Seven stations and 27 questions", icon: Activity, access: "Sign-in required" },
      { to: "/clinical", label: "Clinical case simulator", detail: "Shared patient cases and ward-round practice", icon: Stethoscope, access: "Sign-in required" },
    ],
    note: "The current catalogue does not yet contain a dedicated Year 5 library or curated Year 5 course outline. These links are verified shared clinical resources, not a complete Year 5 curriculum map.",
  },
  6: {
    kicker: "Senior clerkship",
    title: "Prepare with senior-clerkship material",
    description: "The current Year 6 catalogue includes a Paediatrics senior-clerkship outline and five indexed senior-clerkship paper notes across Internal Medicine, Paediatrics, Gynaecology and Psychiatry.",
    resources: [
      { to: "/course-outlines/year-6", label: "Year 6 course outline", detail: "Paediatrics & Child Health senior-clerkship outline", icon: ClipboardCheck },
      { to: "/notes?year=6", label: "Year 6 senior-clerkship papers", detail: "Five indexed paper notes across Internal Medicine, Paediatrics, Gynaecology and Psychiatry", icon: BookOpen },
      { to: "/papers?year=6", label: "Year 6 past-paper catalogue", detail: "Open the paper collection filtered to Year 6", icon: FileText, access: "Sign-in required" },
      { to: "/clinical/osce-2019", label: "Clinical OSCE practice", detail: "Shared Internal Medicine OSCE bank: 34 stations and 110 questions", icon: Stethoscope, access: "Sign-in required" },
    ],
    note: "A dedicated Year 6 course-library catalogue is not currently registered. This section links to the published Paediatrics senior-clerkship outline and five indexed paper notes, alongside shared clinical practice tools.",
  },
};

export default function Index() {
  const { year: homeYear } = useScopedYear();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    updateMetaTags({
      title: "Medical Study Notes, MCQs, Past Papers & Flashcards | OmpathStudy",
      description: "Explore medical study notes, MCQ banks, past papers, flashcards, clinical cases and revision tools. Browse by course and academic year.",
    });
    let active = true;
    getAllCategories()
      .then((rows) => { if (active) setCategories(rows); })
      .catch(() => { if (active) setCategories([]); })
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
        <div className="pointer-events-none absolute -right-28 -top-36 h-96 w-96 rounded-full bg-primary/25 blur-3xl" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-5 pb-10 pt-10 sm:pb-14 sm:pt-14 lg:pb-16 lg:pt-16">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/65">
              {homeYear ? "Selected year · Year " + homeYear : "A better way to study"}
            </p>
            <h1 className="mt-3 max-w-3xl font-serif text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Learn it. Practise it. <span className="text-[hsl(var(--highlight))]">Remember it.</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/75 sm:text-lg">
              One place for study notes, question banks, past papers, flashcards and clinical practice. Choose a year to bring the most relevant material forward.
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const term = query.trim();
                if (user) navigate(term ? "/search?q=" + encodeURIComponent(term) : "/search");
                else navigate(term ? "/blog?q=" + encodeURIComponent(term) : "/blog");
              }}
              role="search"
              className="mt-7 flex min-h-14 max-w-2xl overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-white/20 focus-within:ring-2 focus-within:ring-[hsl(var(--highlight))]"
            >
              <span className="flex items-center pl-4 text-slate-500"><Search className="h-5 w-5" aria-hidden /></span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={user ? "Search notes, topics, questions or drugs" : "Search published study notes"}
                aria-label="Search learning resources"
                className="min-w-0 flex-1 bg-transparent px-3 py-3.5 text-[15px] text-slate-900 placeholder:text-slate-500 focus:outline-none"
              />
              <button type="submit" className="m-1 inline-flex items-center gap-2 rounded-lg bg-primary px-5 text-sm font-bold text-primary-foreground hover:opacity-90">
                Search <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </form>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/75">
              <a href="#browse-years" className="font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">Browse academic years</a>
              {user
                ? <Link to="/exams" className="hover:text-white">Try a timed exam</Link>
                : <Link to="/mcqs" className="hover:text-white">Browse MCQ banks</Link>}
              <Link to="/topics" className="hover:text-white">Explore topics A–Z</Link>
            </div>
          </div>
          <div className="mt-9 grid max-w-2xl grid-cols-3 gap-3 border-t border-white/15 pt-5 sm:mt-10">
            <div><p className="font-serif text-2xl font-bold sm:text-3xl">{loadingCategories ? "—" : allCounts.notes.toLocaleString()}</p><p className="mt-0.5 text-xs text-white/60">Published notes</p></div>
            <div><p className="font-serif text-2xl font-bold sm:text-3xl">{loadingCategories ? "—" : allCounts.mcqs.toLocaleString()}</p><p className="mt-0.5 text-xs text-white/60">MCQ sets</p></div>
            <div><p className="font-serif text-2xl font-bold sm:text-3xl">{loadingCategories ? "—" : allCounts.flashcards.toLocaleString()}</p><p className="mt-0.5 text-xs text-white/60">Flashcard sets</p></div>
          </div>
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
              {selectedYearCategories.slice(0, 12).map((category) => (
                <Link key={category.name} to={"/blog?year=" + encodeURIComponent("Year " + homeYear) + "&unit=" + encodeURIComponent(category.name)} className="rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-primary/50 hover:bg-muted/40">
                  <span className="block font-semibold text-foreground">{getCategoryDisplayName(category.name)}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{category.articles} notes · {category.mcqs} MCQ sets · {category.flashcards} flashcard sets</span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-5 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">The year hub contains the available units and resources for this year.</p>
          )}
          {YEAR_SPOTLIGHTS[homeYear] && (
            <div className="mt-7 rounded-2xl border border-primary/25 bg-primary/5 p-4 sm:p-5">
              <div className="max-w-3xl">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">{YEAR_SPOTLIGHTS[homeYear].kicker}</p>
                <h3 className="mt-1 font-serif text-xl font-bold text-foreground sm:text-2xl">{YEAR_SPOTLIGHTS[homeYear].title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{YEAR_SPOTLIGHTS[homeYear].description}</p>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {YEAR_SPOTLIGHTS[homeYear].resources.map((item) => (
                  <Link key={item.to} to={item.to} className="group flex min-h-24 items-start gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/50">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><item.icon className="h-4.5 w-4.5" aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold text-foreground">{item.label}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{item.detail}</span>
                      {item.access && <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-muted-foreground"><LockKeyhole className="h-3 w-3" />{item.access}</span>}
                    </span>
                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                  </Link>
                ))}
              </div>
              {YEAR_SPOTLIGHTS[homeYear].note && <p className="mt-3 rounded-lg border border-dashed border-border bg-background/70 p-3 text-xs leading-relaxed text-muted-foreground">{YEAR_SPOTLIGHTS[homeYear].note}</p>}
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-4 text-sm">
            <Link to={"/mcqs?year=Year%20" + homeYear} className="font-semibold text-primary hover:underline">Year {homeYear} MCQs</Link>
            <Link to={"/papers?year=" + homeYear} className="font-semibold text-primary hover:underline">Year {homeYear} past papers</Link>
            <Link to={"/flashcards?year=Year%20" + homeYear} className="font-semibold text-primary hover:underline">Year {homeYear} flashcards</Link>
          </div>
        </section>
      )}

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
                {item.access && <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-muted-foreground"><LockKeyhole className="h-3 w-3" />{item.access}</span>}
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" aria-hidden />
            </Link>
          ))}
        </div>
      </section>

      {!user && (
        <section className="mx-auto max-w-6xl px-5 pb-8" aria-labelledby="guest-resources">
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Guest access</p>
              <h2 id="guest-resources" className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">Start exploring without an account</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">You can read notes, browse topics, view course outlines and explore the research and pharmacology resources before signing in.</p>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {GUEST_LINKS.map((item) => (
                <Link key={item.to} to={item.to} className="flex items-center gap-3 rounded-xl border border-border bg-background p-3 transition-colors hover:border-primary/50">
                  <item.icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0"><span className="block text-sm font-semibold text-foreground">{item.label}</span><span className="mt-0.5 block text-xs text-muted-foreground">{item.detail}</span></span>
                </Link>
              ))}
            </div>
            <div className="mt-5 border-t border-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h3 className="font-serif text-lg font-bold text-foreground">Sign in to unlock practice tools</h3><p className="text-xs text-muted-foreground">Some question sets and interactive revision features are member-only.</p></div>
                <Link to="/login" className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">Sign in</Link>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {MEMBER_LINKS.map((item) => (
                  <Link key={item.to} to={item.to} className="flex items-start gap-2 rounded-lg bg-muted/50 p-3 transition-colors hover:bg-muted">
                    <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0"><span className="block text-sm font-semibold text-foreground">{item.label}</span><span className="mt-0.5 block text-xs text-muted-foreground">{item.detail}</span></span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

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
                  <span>{group.totals.notes} notes · {group.totals.mcqs} MCQ sets</span><span className="font-bold text-primary">Open <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></span>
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
          {user ? <>
            <Link to="/flashcards/today" className="font-semibold text-primary hover:underline">Review today's flashcards</Link>
            <Link to="/daily/week" className="font-semibold text-primary hover:underline">Weekly review</Link>
            <Link to="/smart-practice" className="font-semibold text-primary hover:underline">Smart practice</Link>
          </> : <Link to="/login" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"><LockKeyhole className="h-3.5 w-3.5" /> Sign in for daily flashcards and smart practice</Link>}
        </div>
      </section>

      <section className="border-y border-border bg-muted/25">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-12">
          <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Beyond the basics</p><h2 className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">More ways to learn</h2></div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MORE_LINKS.map((item) => (
              <Link key={item.to} to={item.to} className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/50">
                <item.icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-foreground">{item.label}</span><span className="block text-xs text-muted-foreground">{item.detail}</span>{item.access && <span className="mt-1 block text-[10px] font-bold text-muted-foreground">{item.access}</span>}</span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-10 sm:py-12" aria-labelledby="clinical-osce">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Clinical and practical learning</p>
            <h2 id="clinical-osce" className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">Clinical cases, OSCEs and image stations</h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">These resources are easy to miss in the main navigation. They include case-based reasoning, timed stations and image interpretation.</p>
          </div>
          <Link to="/clinical" className="text-sm font-semibold text-primary hover:underline">{user ? "Open clinical hub" : "Sign in for clinical practice"} <ArrowRight className="ml-1 inline h-4 w-4" /></Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CLINICAL_LINKS.map((item) => (
            <Link key={item.to} to={item.to} className="group flex min-h-36 flex-col rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/30">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><item.icon className="h-5 w-5" aria-hidden /></span>
              <span className="mt-3 font-bold text-foreground">{item.label}</span>
              <span className="mt-1 flex-1 text-xs leading-relaxed text-muted-foreground">{item.detail}</span>
              {!user && <span className="mt-3 inline-flex items-center gap-1 text-[10px] font-bold text-muted-foreground"><LockKeyhole className="h-3 w-3" />Sign in to open</span>}
              <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary">Explore <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" /></span>
            </Link>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">The OSCE banks currently indexed here contain 34 Internal Medicine stations with 110 questions, plus a separate seven-station photo and imaging pack with 27 questions. Clinical simulator and OSCE routes require sign-in.</p>
      </section>

      <DeferredHomeSection minHeight={240}><RecentlyPublished className="mx-auto max-w-6xl px-5 py-10" limit={8} year={homeYear ?? undefined} directNavigation /></DeferredHomeSection>
      {!homeYear && <DeferredHomeSection minHeight={200}><RecentNotes /></DeferredHomeSection>}

      <div className="mx-auto max-w-6xl px-5 py-6">
        <DeferredHomeSection minHeight={100}><ContestPromo /></DeferredHomeSection>
        <DeferredHomeSection minHeight={120}><FriendZoneTeaser title="Study with others" blurb="Challenge a friend, join a game or revise together using questions from the learning library." /></DeferredHomeSection>
      </div>

      {!user && <DeferredHomeSection minHeight={150}><CoursePicker /></DeferredHomeSection>}
      <DeferredHomeSection minHeight={160}><HomeStories /></DeferredHomeSection>

    </div>
  );
}
