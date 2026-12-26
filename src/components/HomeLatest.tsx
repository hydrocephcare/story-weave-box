import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { loadPublishedResources, type ResourceRow } from "@/components/RecentlyPublished";
import { iconFor, photoFor } from "@/components/UnitTile";
import { unitLabel } from "@/lib/unitGroups";
import { cn } from "@/lib/utils";

const TABS: { id: string; label: string; kinds: string[] | null }[] = [
  { id: "all", label: "Everything", kinds: null },
  { id: "notes", label: "Notes", kinds: ["Study note"] },
  { id: "mcqs", label: "MCQs", kinds: ["MCQ bank"] },
  { id: "papers", label: "CATs and papers", kinds: ["CAT", "Past paper", "Timed exam"] },
  { id: "cards", label: "Flashcards", kinds: ["Flashcards"] },
];
const ago = (at: number) => {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? `${days} days ago` : new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

/** What was added most recently for the year on show, filtered by the kind of material. */
export default function HomeLatest({ year, className = "mx-auto max-w-6xl px-5 pt-12 sm:pt-16" }: { year: number; className?: string }) {
  const [rows, setRows] = useState<ResourceRow[] | null>(null);
  const [tab, setTab] = useState("all");
  useEffect(() => { let on = true; void loadPublishedResources().then((r) => { if (on) setRows(r); }); return () => { on = false; }; }, []);

  const inYear = useMemo(() => (rows ?? []).filter((r) => r.year === year && r.kind !== "Student story"), [rows, year]);
  const tabs = TABS.filter((t) => !t.kinds || inYear.some((r) => t.kinds!.includes(r.kind)));
  const active = tabs.find((t) => t.id === tab) ?? TABS[0];
  const shown = useMemo(() => {
    const pool = active.kinds ? inYear.filter((r) => active.kinds!.includes(r.kind)) : inYear;
    if (active.kinds) return pool.slice(0, 8);
    // one busy upload day must not fill the whole list: at most three from the same unit
    const perUnit = new Map<string, number>();
    return pool.filter((r) => { const n = perUnit.get(unitLabel(r.unit)) ?? 0; perUnit.set(unitLabel(r.unit), n + 1); return n < 3; }).slice(0, 8);
  }, [inYear, active]);

  if (rows && !inYear.length) return null;
  return (
    <section className={className} aria-labelledby="home-latest">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="home-latest" className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">New in Year {year}</h2>
        <Link to={`/recent?year=${year}`} className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">Everything new <ArrowRight className="h-4 w-4" aria-hidden /></Link>
      </div>
      <div className="mt-3 flex gap-5 overflow-x-auto border-b border-border" style={{ scrollbarWidth: "none" }} role="group" aria-label="Kind of material">
        {tabs.map((t) => <button key={t.id} type="button" aria-pressed={active.id === t.id} onClick={() => setTab(t.id)} className={cn("-mb-px shrink-0 border-b-2 py-2.5 text-sm font-semibold", active.id === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{t.label}</button>)}
      </div>
      {!rows ? (
        <div className="mt-4 grid gap-x-10 gap-y-3 lg:grid-cols-2">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />)}</div>
      ) : (
        <ul className="grid grid-cols-1 gap-x-10 lg:grid-cols-2">
          {shown.map((r) => {
            const unit = unitLabel(r.unit), photo = photoFor(unit), Icon = iconFor(unit);
            return (
              <li key={r.key} className="min-w-0 border-b border-border/70">
                <Link to={r.to} className="group flex items-center gap-4 py-3.5">
                  {photo ? <img src={photo} alt="" loading="lazy" className="h-12 w-[4.5rem] shrink-0 rounded-md object-cover" /> : <span className="flex h-12 w-[4.5rem] shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"><Icon className="h-5 w-5" aria-hidden /></span>}
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[15px] font-semibold leading-snug group-hover:text-primary">{r.title}</span>
                    <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{r.kind} · {unit} · {ago(r.at)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
