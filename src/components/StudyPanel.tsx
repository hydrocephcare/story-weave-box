import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, CalendarDays, Flame, ListChecks, Download, Network, Stethoscope, FileQuestion, GraduationCap, MapPin, Timer } from "lucide-react";
import registry from "@/data/libraries.json";
import { useAuth } from "@/hooks/useAuth";
import { chooseYear, useMyYear as useAcademicYear } from "@/hooks/useMyYear";
import { buildBlogPath } from "@/lib/store";
import { getRecentArticles, type RecentArticle } from "@/lib/progress-store";
import { MBCHB_2026_TRIMESTER_1 } from "@/lib/timetable2026";
import { formatUnitEntry, unitNameMap, useSiteConfig, useTimetable } from "@/lib/siteConfig";
import { useStudyLog } from "@/lib/studyLog";
import { libraryPath } from "@/lib/libraryMeta";
import { startDownload } from "@/lib/driveDownload";
import { shelfToFile, toggleSaved, useFileShelf, type ShelfItem } from "@/lib/fileShelf";
import DriveFileViewer, { cleanName, downloadUrl } from "@/components/DriveFileViewer";
import FileThumb from "@/components/FileThumb";
import { AnnouncementCard } from "@/components/YearHubPanel";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const safeGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const safeSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } };

/** Backwards-compatible tuple API, delegated to the shared account-aware year context. */
export function useMyYear(preferred?: number | null): [number, (y: number) => void] {
  const { user } = useAuth();
  const { year: activeYear } = useAcademicYear();
  const preferredYear = preferred && preferred >= 1 && preferred <= 6 ? preferred : null;
  useEffect(() => {
    if (preferredYear) chooseYear(preferredYear, user?.id);
  }, [preferredYear, user?.id]);
  return [
    preferredYear ?? activeYear ?? 1,
    (year) => chooseYear(year, user?.id),
  ];
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysBetween = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000);
const parseDate = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };

/** The next teaching day's sessions for a year, with a group picker that is remembered on this device. */
export function TodayClasses({ year, wide = false }: { year: number; wide?: boolean }) {
  const tables = useTimetable(year);
  const names = unitNameMap(useSiteConfig());
  const groups = useMemo(() => [...new Set(tables.flatMap((t) => t.rows.map((r) => r.group ?? "").filter(Boolean)))].sort(), [tables]);
  const [group, setGroup] = useState("");
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { setGroup(safeGet(`ompath_group_y${year}`) ?? ""); }, [year]);

  const today = new Date();
  const found = useMemo(() => {
    for (let offset = 0; offset < 7; offset++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
      const day = DAYS[d.getDay()];
      const rows = tables.flatMap((t) => t.rows.filter((r) => r.day === day && (!group || !r.group || r.group === group)));
      if (rows.length) return { offset, day, rows };
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tables, group, today.toDateString()]);

  const teachingOver = daysBetween(today, parseDate(MBCHB_2026_TRIMESTER_1.teachingEndDate)) < 0;
  const notStarted = daysBetween(today, parseDate(MBCHB_2026_TRIMESTER_1.startDate)) > 0;
  const pick = (g: string) => { setGroup(g); safeSet(`ompath_group_y${year}`, g); };
  const label = found ? (found.offset === 0 ? "Today" : found.offset === 1 ? "Tomorrow" : found.day) : "";

  if (!tables.length) return <p className="text-[13px] text-muted-foreground">No timetable published for Year {year} yet.</p>;

  return (
    <div>
      {groups.length > 1 && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Choose your group">
          <span className="text-[13px] text-muted-foreground">My group</span>
          {["", ...groups].map((g) => (
            <button key={g || "all"} type="button" onClick={() => pick(g)} aria-pressed={group === g} className={`rounded-full border px-2.5 py-0.5 text-[13px] font-bold transition-colors ${group === g ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-primary/50"}`}>{g || "All"}</button>
          ))}
        </div>
      )}
      {teachingOver ? (
        <p className="text-[13px] text-muted-foreground">{daysBetween(today, new Date(2026, 11, 12)) >= 0 ? "Trimester 1 teaching ended on 4 Dec. End-of-semester CATs run 8–12 Dec 2026." : "Trimester 1 is finished. New classes show here once the next timetable is published."}</p>
      ) : !found ? (
        <p className="text-[13px] text-muted-foreground">No sessions listed for {group ? `group ${group}` : "this year"} this week.</p>
      ) : (
        <div>
          <p className="mb-1.5 text-[13px] font-bold text-foreground">{notStarted ? "First week · " : ""}{label}{found.offset > 1 ? "" : ` · ${found.day}`}</p>
          <ul className={`space-y-1.5 ${wide ? "sm:grid sm:grid-cols-2 sm:gap-2 sm:space-y-0" : ""}`}>
            {found.rows.flatMap((r, i) => r.entries.map((e, k) => ({ r, i, e, k }))).filter(({ e }) => !/change ?over|lunch/i.test(e)).slice(0, wide ? (showAll ? 60 : 6) : 3).map(({ r, i, e, k }, n) => {
              const { title, sub } = formatUnitEntry(e, names);
              return (
                <li key={`${i}-${k}`} className={`items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 ${wide && !showAll && n >= 3 ? "hidden sm:flex" : "flex"}`}>
                  <Timer className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
                  <span className="min-w-0 text-[13px] leading-snug"><span className="font-bold text-foreground">{title}</span>{sub && <span className="flex items-center gap-1 text-muted-foreground"><MapPin className="h-2.5 w-2.5 shrink-0" />{sub}</span>}{r.group ? <span className="text-primary"> · group {r.group}</span> : null}</span>
                </li>
              );
            })}
          </ul>
          {wide && !showAll && found.rows.reduce((n, r) => n + r.entries.length, 0) > 6 && <button type="button" onClick={() => setShowAll(true)} className="mt-2 text-[13px] font-bold text-primary hover:underline">Show all {found.rows.reduce((n, r) => n + r.entries.length, 0)} sessions</button>}
          {!wide && found.rows.reduce((n, r) => n + r.entries.length, 0) > 3 && <p className="mt-1 text-xs text-muted-foreground">+{found.rows.reduce((n, r) => n + r.entries.length, 0) - 3} more — open the full timetable.</p>}
        </div>
      )}
      <Link to={`/timetable/year-${year}`} className="mt-2 inline-flex items-center gap-1 text-[13px] font-bold text-primary hover:underline"><CalendarDays className="h-3 w-3" /> Full Year {year} timetable</Link>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-border pt-4">
      <h3 className="mb-2 text-sm font-bold text-foreground">{title}</h3>
      {children}
    </section>
  );
}

function ShelfRow({ item, onOpen }: { item: ShelfItem; onOpen: () => void }) {
  return (
    <li className="group flex items-center gap-2">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2 text-left">
        <FileThumb id={item.id} kind={item.kind} className="h-9 w-7" />
        <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold text-foreground group-hover:text-primary">{cleanName(item.name)}</span>{item.where && <span className="block truncate text-xs text-muted-foreground">{item.where}</span>}</span>
      </button>
      <a href={downloadUrl(item.id)} onClick={(e) => { e.preventDefault(); startDownload(item.id, item.name); }} aria-label={`Download ${cleanName(item.name)}`} className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary"><Download className="h-3.5 w-3.5" /></a>
    </li>
  );
}

/** Right-hand dashboard: countdown, timetable, shortcuts, continue reading and the learner's saved files. */
export default function StudyPanel({ year: preferredYear }: { year?: number | null }) {
  const { user } = useAuth();
  const [year, setYear] = useMyYear(preferredYear);
  const [recentArticles, setRecentArticles] = useState<RecentArticle[]>([]);
  const { saved, recent } = useFileShelf();
  const [viewer, setViewer] = useState<{ items: ShelfItem[]; index: number } | null>(null);
  useEffect(() => { setRecentArticles(getRecentArticles().slice(0, 3)); }, []);

  const lib = registry.libraries.find((l) => l.year === year);
  let lastOutline: { id: string; title: string; year: number } | null = null;
  try { lastOutline = JSON.parse(localStorage.getItem("ompath_last_outline") ?? "null"); } catch { /* none yet */ }
  const cfg = useSiteConfig();
  const { streak } = useStudyLog();
  const nextDate = cfg.keyDates.filter((d) => d.date && daysBetween(new Date(), parseDate(d.date)) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0];
  const catIn = nextDate ? daysBetween(new Date(), parseDate(nextDate.date)) : -1;
  const name = (user?.user_metadata?.full_name as string | undefined)?.split(" ")[0] ?? user?.email?.split("@")[0];

  const links = [
    { to: `/timetable/year-${year}`, label: "Timetable", icon: CalendarDays },
    { to: `/books/year-${year}`, label: "Books", icon: BookOpen },
    { to: `/mcqs?year=${encodeURIComponent(`Year ${year}`)}`, label: "MCQs", icon: ListChecks },
    { to: `/exams?year=${encodeURIComponent(`Year ${year}`)}`, label: "Exams", icon: FileQuestion },
    { to: `/flashcards?year=${encodeURIComponent(`Year ${year}`)}`, label: "Flashcards", icon: GraduationCap },
    { to: "/daily", label: "Daily dose", icon: Flame },
    year >= 4 ? { to: "/clinical", label: "Clinical sim", icon: Stethoscope } : { to: "/study-map", label: "Study map", icon: Network },
  ];

  return (
    <div className="space-y-5">
      <AnnouncementCard />
      <section className="rounded-xl bg-[hsl(var(--ink))] p-5 text-white">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate font-serif text-lg font-bold">{name ? `Hello, ${name}` : "Your study desk"}</p>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="My year" className="h-8 shrink-0 rounded-md bg-white/10 px-2 text-[13px] font-semibold text-white">
            {[1, 2, 3, 4, 5, 6].map((y) => <option key={y} value={y} className="text-slate-900">Year {y}</option>)}
          </select>
        </div>
        {catIn >= 0 && nextDate && <p className="mt-4 flex items-end gap-2.5"><span className="font-serif text-5xl font-bold leading-[0.85] tabular-nums text-[hsl(var(--highlight))]">{catIn}</span><span className="text-sm leading-tight text-white/80">day{catIn === 1 ? "" : "s"} to<br />{nextDate.label}</span></p>}
        {catIn >= 0 && nextDate && (() => {
          const cat = /cat|exam/i.test(nextDate.label);
          const msg = catIn === 0 ? `${nextDate.label} are today. You have prepared for this. Good luck.` : catIn <= 3 && cat ? `${nextDate.label} are almost here. Sleep well and revise only your weak topics.` : catIn <= 14 && cat ? `${nextDate.label} are close. A little each day beats a night before: try Smart revision.` : catIn <= 30 && cat ? `Plan your revision for ${nextDate.label} now: pick a few topics each day.` : "";
          return msg ? <p className="mt-2 text-[13px] leading-snug text-white/75">{msg}</p> : null;
        })()}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link to="/revise" className="rounded-lg bg-[hsl(var(--highlight))] px-3 py-2.5 text-center text-sm font-bold text-slate-900 hover:brightness-105">Revise now</Link>
          <Link to="/my-week" className="rounded-lg bg-white/10 px-3 py-2.5 text-center text-sm font-bold hover:bg-white/20">My week</Link>
        </div>
        {streak > 0 && <p className="mt-3 flex items-center gap-1.5 text-[13px] text-white/75"><Flame className="h-4 w-4 text-[hsl(var(--highlight))]" aria-hidden />{streak}-day streak</p>}
        {!user && <Link to="/login" className="mt-3 inline-block text-[13px] font-bold underline underline-offset-4">Sign in to keep your progress</Link>}
      </section>

      <Card title={`Year ${year} classes`}><TodayClasses year={year} /></Card>

      <Card title="Shortcuts">
        <div className="grid grid-cols-2 gap-x-4">
          {links.map((l) => (
            <Link key={l.label} to={l.to} className="flex items-center gap-2 py-1.5 text-sm font-semibold text-foreground hover:text-primary"><l.icon className="h-4 w-4 shrink-0 text-primary" /> <span className="truncate">{l.label}</span></Link>
          ))}
        </div>
      </Card>

      {lastOutline && (
        <Card title="Your outline">
          <Link to={`/course-outlines/${lastOutline.id}`} className="block truncate rounded-md px-1.5 py-1 text-[13px] font-bold text-foreground hover:bg-muted hover:text-primary">Continue {lastOutline.title} (Year {lastOutline.year}) →</Link>
        </Card>
      )}

      {recentArticles.length > 0 && (
        <Card title="Continue reading">
          <ul className="space-y-1">
            {recentArticles.map((a) => <li key={a.id}><Link to={buildBlogPath(a)} className="block truncate rounded-md px-1.5 py-1 text-[13px] font-medium text-foreground hover:bg-muted hover:text-primary">{a.title}</Link></li>)}
          </ul>
        </Card>
      )}

      {saved.length > 0 && (
        <Card title={`Saved files (${saved.length})`}>
          <ul className="space-y-2">{saved.slice(0, 4).map((i, k) => <ShelfRow key={i.id} item={i} onOpen={() => setViewer({ items: saved, index: k })} />)}</ul>
        </Card>
      )}

      <DriveFileViewer
        items={(viewer?.items ?? []).map(shelfToFile)}
        index={viewer ? viewer.index : null}
        onIndexChange={(n) => setViewer((v) => (v && n !== null ? { ...v, index: n } : null))}
        onDownload={(f) => startDownload(f[0], f[1])}
      />
    </div>
  );
}

export { toggleSaved };
