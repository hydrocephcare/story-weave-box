import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Circle, Minus, Plus } from "lucide-react";
import MyNotes from "@/components/MyNotes";
import StudySpace, { Figures } from "@/components/StudySpace";
import { useAuth } from "@/hooks/useAuth";
import { useOutlineProgress } from "@/hooks/useOutlineProgress";
import { TodayClasses, useMyYear } from "@/components/StudyPanel";
import { dayNameOf, dueTasks } from "@/lib/revisionPlan";
import { unitNameMap, useSiteConfig, useTimetable } from "@/lib/siteConfig";
import { setTaskDone, useStudyLog } from "@/lib/studyLog";
import { useFileShelf } from "@/lib/fileShelf";
import { useTopicFlags } from "@/lib/topicFlags";
import { loadYearOutlines } from "@/lib/outlineEngine";
import { prettyTitle } from "@/lib/libraryMeta";
import type { CourseOutline } from "@/data/courseOutlines";

const GOAL_KEY = "ompath_daily_goal";
const readGoal = () => { try { const g = Number(localStorage.getItem(GOAL_KEY)); return g >= 10 && g <= 600 ? g : 60; } catch { return 60; } };

/** /dashboard — the learner's day at a glance: goal, streak, classes, due revision, outline progress, saved files. */
export default function Dashboard() {
  const { user } = useAuth();
  const [year, setYear] = useMyYear();
  const tables = useTimetable(year);
  const cfg = useSiteConfig();
  const names = useMemo(() => unitNameMap(cfg), [cfg]);
  const { streak, todayMinutes, week, done } = useStudyLog();
  const { saved } = useFileShelf();
  const flags = useTopicFlags();
  const { done: outlineDone } = useOutlineProgress(user?.id ?? null);
  const [goal, setGoalState] = useState(readGoal);
  const [outlines, setOutlines] = useState<CourseOutline[]>([]);
  const [group, setGroup] = useState("");

  useEffect(() => { try { setGroup(localStorage.getItem(`ompath_group_y${year}`) ?? ""); } catch { setGroup(""); } }, [year]);
  useEffect(() => { let on = true; loadYearOutlines(Math.min(year, 4)).then((l) => { if (on) setOutlines(l); }); return () => { on = false; }; }, [year]);

  const setGoal = (g: number) => { const v = Math.max(10, Math.min(600, g)); setGoalState(v); try { localStorage.setItem(GOAL_KEY, String(v)); } catch { /* storage blocked */ } };
  const tasks = useMemo(() => dueTasks(tables, group, names), [tables, group, names]);
  const tasksDone = tasks.filter((t) => done.has(t.id)).length;
  const name = (user?.user_metadata?.full_name as string | undefined)?.split(" ")[0] ?? user?.email?.split("@")[0];
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const maxMin = Math.max(goal, ...week.map((w) => w.minutes));

  const progress = outlines.map((o) => {
    const total = o.sections.reduce((n, s) => n + s.items.length, 0);
    const d = o.sections.reduce((n, s) => n + s.items.filter((i) => outlineDone.has(i.id)).length, 0);
    return { o, total, d };
  }).filter((p) => p.d > 0 || !p.o.auto).sort((a, b) => b.d / Math.max(b.total, 1) - a.d / Math.max(a.total, 1)).slice(0, 6);

  const h2 = "font-serif text-2xl font-bold", more = "shrink-0 text-sm font-semibold text-primary hover:underline";
  return (
    <StudySpace here="/dashboard" title={`${hello}${name ? `, ${name}` : ""}`} lead={new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
      aside={<div className="flex flex-wrap items-center gap-2">
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="My year" className="h-11 rounded-xl border border-white/25 bg-transparent px-3 text-sm font-bold text-white [&>option]:text-slate-900">{[1, 2, 3, 4, 5, 6].map((y) => <option key={y} value={y}>Year {y}</option>)}</select>
        <Link to="/smart-practice" className="rounded-full bg-[hsl(var(--highlight))] px-5 py-2.5 text-sm font-bold text-[hsl(var(--ink))] hover:opacity-90">Ten questions for me</Link>
      </div>}>
      <Figures items={[
        { value: todayMinutes, label: `of ${goal} minutes today` },
        { value: streak, label: streak === 1 ? "day in a row" : "days in a row" },
        { value: tasks.length ? `${tasksDone}/${tasks.length}` : 0, label: tasks.length ? "reviews done today" : "reviews due today" },
        { value: saved.length, label: saved.length === 1 ? "saved file" : "saved files" },
      ]} />

      <div className="mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-12">
          {tasks.length > 0 && <section>
            <div className="flex items-baseline justify-between gap-3"><h2 className={h2}>Due today</h2><Link to="/revise" className={more}>{tasks.length > 5 ? `All ${tasks.length}` : "Open"}</Link></div>
            <ul className="mt-1">
              {tasks.slice(0, 5).map((t) => {
                const isDone = done.has(t.id);
                return (
                  <li key={t.id}>
                    <button type="button" onClick={() => setTaskDone(t.id, !isDone)} aria-pressed={isDone} className="flex w-full items-start gap-3 border-b border-border py-3 text-left">
                      {isDone ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" /> : <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />}
                      <span className="min-w-0"><span className={`block text-[15px] font-semibold leading-snug ${isDone ? "text-muted-foreground line-through" : ""}`}>{t.subject}</span><span className="mt-0.5 block text-[13px] text-muted-foreground">{t.label}</span></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>}

          <MyNotes />

          {progress.length > 0 && year <= 4 && <section>
            <div className="flex items-baseline justify-between gap-3"><h2 className={h2}>Course outlines</h2><Link to={`/course-outlines/year-${year}`} className={more}>All of Year {year}</Link></div>
            <ul className="mt-1 grid gap-x-12 md:grid-cols-2">
              {progress.map(({ o, total, d }) => (
                <li key={o.id}>
                  <Link to={`/course-outlines/${o.id}`} className="group block border-b border-border py-3">
                    <span className="flex items-baseline justify-between gap-3"><span className="text-[15px] font-semibold leading-snug group-hover:text-primary">{o.department}</span><span className="shrink-0 text-[13px] text-muted-foreground">{d ? `${d} of ${total}` : `${total} topics`}</span></span>
                    {d > 0 && <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${(d / Math.max(total, 1)) * 100}%` }} /></span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>}
        </div>

        <aside className="space-y-10 max-lg:border-t max-lg:border-border max-lg:pt-8">
          <section><h2 className={`mb-2 ${h2}`}>Classes</h2><TodayClasses year={year} /></section>

          <section>
            <div className="flex items-center justify-between gap-3">
              <h2 className={h2}>Daily goal</h2>
              <div className="flex items-center gap-1 text-sm font-semibold">
                <button type="button" onClick={() => setGoal(goal - 15)} aria-label="Lower goal by 15 minutes" className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"><Minus className="h-4 w-4" /></button>
                <span className="tabular-nums">{goal} min</span>
                <button type="button" onClick={() => setGoal(goal + 15)} aria-label="Raise goal by 15 minutes" className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"><Plus className="h-4 w-4" /></button>
              </div>
            </div>
            <div className="mt-3 flex items-end gap-2" role="img" aria-label={week.map((w) => `${dayNameOf(w.day)} ${w.minutes} minutes`).join(", ")}>
              {week.map((w) => (
                <div key={w.day} className="flex flex-1 flex-col items-center gap-1">
                  <span className="h-4 text-[11px] text-muted-foreground">{w.minutes || ""}</span>
                  <div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(3, (w.minutes / maxMin) * 72)}px`, opacity: !w.minutes ? 0.2 : w.minutes >= goal ? 1 : 0.55 }} />
                  <span className="text-xs text-muted-foreground">{dayNameOf(w.day).slice(0, 1)}</span>
                </div>
              ))}
            </div>
            <Link to="/revise" className="mt-4 inline-block text-sm font-semibold text-primary hover:underline">Start the focus timer</Link>
          </section>

          {flags.length > 0 && <section>
            <h2 className={h2}>Hard topics</h2>
            <ul className="mt-1">{flags.slice(0, 5).map((f) => <li key={f.id}><Link to={`/course-outlines/${f.outlineId}#${encodeURIComponent(f.id)}`} className="block border-b border-border py-2.5 text-[15px] font-semibold leading-snug hover:text-primary">{f.title}</Link></li>)}</ul>
          </section>}

          {saved.length > 0 && <section>
            <h2 className={h2}>Saved files</h2>
            <ul className="mt-1">{saved.slice(0, 5).map((s) => <li key={s.id} className="border-b border-border py-2.5 text-[15px] leading-snug">{prettyTitle(s.name)}</li>)}</ul>
          </section>}
        </aside>
      </div>
    </StudySpace>
  );
}
