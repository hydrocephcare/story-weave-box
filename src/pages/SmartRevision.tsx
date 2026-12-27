import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTopicFlags, toggleFlag } from "@/lib/topicFlags";
import { CheckCircle2, Circle } from "lucide-react";
import StudySpace from "@/components/StudySpace";
import registry from "@/data/libraries.json";
import FocusTimer from "@/components/FocusTimer";
import { useMyYear } from "@/components/StudyPanel";
import { useAuth } from "@/hooks/useAuth";
import { dueTasks, sessionsForDay, WEEKDAYS, dayNameOf, type Session } from "@/lib/revisionPlan";
import { unitNameMap, useSiteConfig, useTimetable } from "@/lib/siteConfig";
import { setTaskDone, todayIso, useStudyLog } from "@/lib/studyLog";
import { libraryPath } from "@/lib/libraryMeta";
import { updateMetaTags } from "@/lib/seo";

const groupKey = (y: number) => `ompath_group_y${y}`;
const safeGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

function SubjectLinks({ subject, year }: { subject: string; year: number }) {
  const lib = registry.libraries.find((l) => l.year === year);
  const q = encodeURIComponent(subject.split(/[ &]/)[0]);
  const y = encodeURIComponent(`Year ${year}`);
  const links: [string, string][] = [
    ...(lib ? [["Files", `${libraryPath(lib)}?q=${q}`] as [string, string]] : []),
    ["Notes", `/blog?year=${y}&q=${q}`], ["Flashcards", `/flashcards?year=${y}`], ["Questions", `/mcqs?year=${y}`],
  ];
  return <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">{links.map(([label, to]) => <Link key={label} to={to} className="text-[13px] font-semibold text-primary hover:underline">{label}</Link>)}</div>;
}

/** /revise — revision built from the learner's own timetable: what is due today, what is coming, and a focus timer. */
export default function SmartRevision() {
  const { user } = useAuth();
  const [year, setYear] = useMyYear();
  const tables = useTimetable(year);
  const cfg = useSiteConfig();
  const names = useMemo(() => unitNameMap(cfg), [cfg]);
  const [group, setGroup] = useState("");
  const { streak, todayMinutes, week, done } = useStudyLog();
  const flagged = useTopicFlags();

  useEffect(() => { updateMetaTags({ title: "Due today | OmpathStudy", description: "Spaced revision built from your MBChB timetable: what to review today, what to skim before class, plus a focus timer and study streak." }); }, []);
  useEffect(() => { setGroup(safeGet(groupKey(year)) ?? ""); }, [year]);
  const pickGroup = (g: string) => { setGroup(g); try { localStorage.setItem(groupKey(year), g); } catch { /* storage blocked */ } };

  const groups = useMemo(() => [...new Set(tables.flatMap((t) => t.rows.map((r) => r.group ?? "").filter(Boolean)))].sort(), [tables]);
  const tasks = useMemo(() => dueTasks(tables, group, names), [tables, group, names]);
  const doneCount = tasks.filter((t) => done.has(t.id)).length;
  const weekPlan = useMemo(() => WEEKDAYS.slice(0, 6).map((day) => ({ day, sessions: sessionsForDay(tables, day, group, names) })).filter((d) => d.sessions.length), [tables, group, names]);
  const today = dayNameOf(todayIso());
  const maxMin = Math.max(30, ...week.map((w) => w.minutes));

  const subjectsThisWeek = useMemo(() => {
    const m = new Map<string, Session>();
    weekPlan.forEach((d) => d.sessions.forEach((s) => { if (!m.has(s.key)) m.set(s.key, s); }));
    return [...m.values()];
  }, [weekPlan]);

  const select = "h-11 rounded-xl border border-white/25 bg-transparent px-3 text-sm font-bold text-white [&>option]:text-slate-900";
  return (
    <StudySpace here="/revise" title="Due today" lead="Subjects you were taught 1, 3 and 7 days ago come back for review, and tomorrow's classes get a quick look."
      aside={<div className="flex flex-wrap gap-2">
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year" className={select}>{[1, 2, 3, 4, 5, 6].map((y) => <option key={y} value={y}>Year {y}</option>)}</select>
        {groups.length > 1 && <select value={group} onChange={(e) => pickGroup(e.target.value)} aria-label="Your group" className={select}><option value="">All groups</option>{groups.map((g) => <option key={g} value={g}>Group {g}</option>)}</select>}
      </div>}>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-10">
          <section aria-labelledby="due-today">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="due-today" className="font-serif text-2xl font-bold">To do</h2>
              {tasks.length > 0 && <span className="text-sm text-muted-foreground">{doneCount} of {tasks.length} done</span>}
            </div>
            {tasks.length > 0 && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${(doneCount / tasks.length) * 100}%` }} /></div>}
            {tasks.length === 0 ? (
              <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-muted-foreground">Nothing is due. There were no classes in the last week for {group ? `group ${group}` : `Year ${year}`}. <Link to="/smart-practice" className="font-semibold text-primary hover:underline">Try ten questions</Link> or start the timer.</p>
            ) : (
              <ul className="mt-1">
                {tasks.map((t) => {
                  const isDone = done.has(t.id);
                  return (
                    <li key={t.id} className="flex items-start gap-3 border-b border-border py-3.5">
                      <button type="button" onClick={() => setTaskDone(t.id, !isDone)} aria-pressed={isDone} aria-label={`${isDone ? "Mark not done" : "Mark done"}: ${t.subject}`} className="-m-2 shrink-0 p-2 text-muted-foreground hover:text-primary">{isDone ? <CheckCircle2 className="h-6 w-6 text-primary" /> : <Circle className="h-6 w-6" />}</button>
                      <div className="min-w-0">
                        <p className={`text-[15px] font-semibold leading-snug ${isDone ? "text-muted-foreground line-through" : ""}`}>{t.subject}</p>
                        <p className="mt-0.5 text-[13px] text-muted-foreground">{t.kind === "prep" ? "Look ahead" : "Review"}. {t.label}</p>
                        <SubjectLinks subject={t.subject} year={year} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {flagged.length > 0 && (
            <section aria-labelledby="hard-topics">
              <h2 id="hard-topics" className="font-serif text-2xl font-bold">Topics you marked as hard</h2>
              <ul className="mt-1">
                {flagged.slice(0, 12).map((f) => (
                  <li key={f.id} className="flex items-center gap-3 border-b border-border py-3">
                    <Link to={`/course-outlines/${f.outlineId}#${encodeURIComponent(f.id)}`} className="group min-w-0 flex-1"><span className="block break-words text-[15px] font-semibold leading-snug group-hover:text-primary">{f.title}</span><span className="block text-[13px] text-muted-foreground">{f.outlineTitle}</span></Link>
                    <button type="button" onClick={() => toggleFlag(f)} className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-[13px] font-semibold hover:border-primary">Got it</button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="week-plan">
            <div className="flex items-baseline justify-between gap-3"><h2 id="week-plan" className="font-serif text-2xl font-bold">This week's classes</h2><Link to={`/timetable/year-${year}`} className="shrink-0 text-sm font-semibold text-primary hover:underline">Full timetable</Link></div>
            {weekPlan.length === 0 ? <p className="mt-2 text-[15px] text-muted-foreground">There is no timetable for Year {year} yet.</p> : (
              <div className="mt-1">
                {weekPlan.map(({ day, sessions }) => (
                  <div key={day} className="grid gap-x-6 border-b border-border py-3 sm:grid-cols-[110px_minmax(0,1fr)]">
                    <p className={`text-[15px] font-semibold ${day === today ? "text-primary" : ""}`}>{day}{day === today && <span className="ml-1.5 text-[13px] font-normal sm:ml-0 sm:block">Today</span>}</p>
                    <ul className="space-y-1">
                      {sessions.map((s) => <li key={`${s.key}${s.code}`} className="text-[15px] leading-snug">{s.subject}{(s.code || s.venue) && <span className="text-[13px] text-muted-foreground"> {[s.code, s.venue].filter(Boolean).join(", ")}</span>}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {subjectsThisWeek.length > 0 && (
            <section aria-labelledby="week-subjects">
              <h2 id="week-subjects" className="font-serif text-2xl font-bold">Material for these subjects</h2>
              <div className="mt-1 grid gap-x-10 sm:grid-cols-2">
                {subjectsThisWeek.map((s) => <div key={s.key} className="border-b border-border py-3"><p className="text-[15px] font-semibold leading-snug">{s.subject}</p><SubjectLinks subject={s.subject} year={year} /></div>)}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-8 max-lg:border-t max-lg:border-border max-lg:pt-8 lg:sticky lg:top-24 lg:self-start">
          <section><h2 className="font-serif text-2xl font-bold">Focus timer</h2><FocusTimer /></section>
          <section>
            <h2 className="font-serif text-2xl font-bold">Last 7 days</h2>
            <p className="mt-1 text-[15px] text-muted-foreground">{todayMinutes} min today{streak > 0 ? `, ${streak} ${streak === 1 ? "day" : "days"} in a row` : ""}.</p>
            <div className="mt-4 flex items-end gap-2" role="img" aria-label={week.map((w) => `${dayNameOf(w.day)} ${w.minutes} minutes`).join(", ")}>
              {week.map((w) => (
                <div key={w.day} className="flex flex-1 flex-col items-center gap-1">
                  <span className="h-4 text-[11px] text-muted-foreground">{w.minutes || ""}</span>
                  <div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(3, (w.minutes / maxMin) * 72)}px`, opacity: w.minutes ? 1 : 0.2 }} />
                  <span className="text-xs text-muted-foreground">{dayNameOf(w.day).slice(0, 1)}</span>
                </div>
              ))}
            </div>
          </section>
          {!user && <p className="text-sm text-muted-foreground"><Link to="/login?redirect=/revise" className="font-semibold text-primary hover:underline">Sign in</Link> to use this with your account. Until then your ticks stay on this device.</p>}
        </aside>
      </div>
    </StudySpace>
  );
}
