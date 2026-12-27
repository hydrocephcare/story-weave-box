import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, CloudUpload, FileText, GraduationCap, ListChecks, Sparkles } from "lucide-react";
import UnitPhotoTile from "@/components/UnitPhotoTile";
import { photosOnce } from "@/components/UnitTile";
import { useAuth } from "@/hooks/useAuth";
import { chooseYear, useMyYear } from "@/hooks/useMyYear";
import { openAI } from "@/lib/aiEvents";
import { getAllCategories } from "@/lib/store";
import { unitsOfYear, type CategoryCount } from "@/lib/unitGroups";
import { cn } from "@/lib/utils";

const ContinueReading = lazy(() => import("@/components/ContinueReading"));
const QuestionOfTheDay = lazy(() => import("@/components/QuestionOfTheDay"));
const HomeLatest = lazy(() => import("@/components/HomeLatest"));
const HomeNews = lazy(() => import("@/components/HomeNews"));

const hello = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

/** The first screen of the Android app: what to do today, then your year. No sales talk: the student already has the app. */
export default function AppHome() {
  const { user } = useAuth();
  const { year: mine } = useMyYear();
  const year = mine ?? 1;
  const [categories, setCategories] = useState<CategoryCount[] | null>(null);
  useEffect(() => { let on = true; getAllCategories().then((c) => { if (on) setCategories(c); }).catch(() => { if (on) setCategories([]); }); return () => { on = false; }; }, []);
  const units = useMemo(() => unitsOfYear(categories ?? [], year), [categories, year]);
  const photos = useMemo(() => photosOnce(units.slice(0, 6).map((u) => u.name)), [units]);
  const meta = (user?.user_metadata ?? {}) as { full_name?: string; name?: string };
  const name = String(meta.full_name || meta.name || "").trim().split(/\s+/)[0];
  const y = encodeURIComponent(`Year ${year}`);
  const quick = [
    { to: `/mcqs?year=${y}`, label: "MCQs", icon: ListChecks }, { to: `/papers?year=${year}`, label: "Papers", icon: FileText },
    { to: "/flashcards", label: "Cards", icon: GraduationCap }, { to: "/contribute", label: "Upload", icon: CloudUpload },
  ];
  return (
    <div className="bg-background pb-8">
      <section className="bg-[hsl(var(--ink))] px-5 pb-6 pt-5 text-white">
        <h1 className="font-serif text-[27px] font-bold leading-tight">{hello()}{name ? `, ${name}` : ""}</h1>
        <div className="mt-4 flex rounded-xl bg-white/10 p-1" role="group" aria-label="Your year">
          {[1, 2, 3, 4, 5, 6].map((n) => <button key={n} type="button" aria-pressed={n === year} aria-label={`Year ${n}`} onClick={() => chooseYear(n, user?.id)} className={cn("h-10 flex-1 rounded-lg text-[15px] font-bold", n === year ? "bg-white text-slate-900" : "text-white/75")}>{n === year ? `Year ${n}` : n}</button>)}
        </div>
        <Link to="/daily" className="mt-4 flex min-h-[72px] items-center gap-3 rounded-xl bg-[hsl(var(--highlight))] px-4 py-3 text-slate-900 active:opacity-90">
          <span className="min-w-0 flex-1"><span className="block text-[17px] font-bold">Today's five questions</span><span className="block text-sm">A short test for Year {year}</span></span>
          <ChevronRight className="h-6 w-6 shrink-0" aria-hidden />
        </Link>
      </section>

      <nav aria-label="Quick links" className="grid grid-cols-4 border-b border-border">
        {quick.map((q) => <Link key={q.label} to={q.to} className="flex min-h-[84px] flex-col items-center justify-center gap-1.5 text-sm font-semibold active:bg-muted"><q.icon className="h-6 w-6 text-primary" aria-hidden />{q.label}</Link>)}
      </nav>

      <div className="px-5 pt-6 empty:hidden [&:not(:has(section))]:hidden"><Suspense fallback={null}><ContinueReading /></Suspense></div>

      <section className="px-5 pt-7" aria-labelledby="app-units">
        <div className="flex items-baseline justify-between gap-3"><h2 id="app-units" className="font-serif text-2xl font-bold">Year {year} units</h2><Link to={`/year/${year}`} className="py-1 text-[15px] font-semibold text-primary">See all</Link></div>
        {categories === null
          ? <div className="mt-3 grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="aspect-[4/3] animate-pulse rounded-xl bg-muted" />)}</div>
          : units.length
            ? <div className="mt-3 grid grid-cols-2 gap-3">{units.slice(0, 6).map((u) => <UnitPhotoTile key={u.key} name={u.name} photo={photos.get(u.name)} to={`/blog?year=${y}&unit=${encodeURIComponent(u.category)}`} detail={[u.articles && `${u.articles} notes`, u.mcqs && `${u.mcqs} MCQ sets`].filter(Boolean).join(", ") || `${u.flashcards} flashcard sets`} />)}</div>
            : <p className="mt-3 text-[15px] text-muted-foreground">The units did not load. Pull down to try again.</p>}
      </section>

      <button type="button" onClick={() => openAI("")} className="mx-5 mt-7 flex w-[calc(100%-2.5rem)] items-center gap-3 rounded-xl bg-primary/10 px-4 py-4 text-left active:bg-primary/20">
        <Sparkles className="h-6 w-6 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1"><span className="block text-[17px] font-bold">Ask Ompath AI</span><span className="block text-sm text-muted-foreground">Any topic, drug or question, explained</span></span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      </button>

      <div className="mx-5 mt-7 rounded-xl border border-border p-4 empty:hidden"><Suspense fallback={<div className="h-56 animate-pulse rounded-lg bg-muted" />}><QuestionOfTheDay /></Suspense></div>
      <Suspense fallback={null}><HomeLatest year={year} /></Suspense>
      <Suspense fallback={null}><HomeNews /></Suspense>
    </div>
  );
}
