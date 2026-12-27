import { FormEvent, useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";
import StudySpace, { Figures, Nothing } from "@/components/StudySpace";
import { useAuth } from "@/hooks/useAuth";
import { getAcademicYears, getUnitsForYear, type Unit } from "@/lib/academic";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";

type PlanRow = Pick<Tables<"revision_plans">, "id" | "title" | "exam_date" | "daily_minutes" | "rest_days" | "unit_ids">;
type PlanItem = Pick<Tables<"revision_plan_items">, "id" | "scheduled_date" | "resource_title" | "activity" | "estimated_minutes" | "status">;

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** YYYY-MM-DD in the learner's local timezone. A plain toISOString().slice(0,10)
 *  shifts the calendar day for anyone east of UTC (e.g. Kenya, UTC+3), which
 *  would silently schedule the first day or two of a plan on the wrong date. */
export function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export interface ScheduleUnit {
  id: string;
  name: string;
}

export interface ScheduleRow {
  scheduled_date: string;
  unit_id: string;
  resource_title: string;
  activity: string;
  estimated_minutes: number;
  display_order: number;
}

/**
 * Pure schedule builder, kept free of Supabase so it can be unit tested.
 * Walks calendar days from `startDate` up to (but not past) `studyDays`
 * ahead -- i.e. never schedules a study session after the exam date -- and
 * skips any day-of-week listed in `restDays` (0=Sun..6=Sat).
 */
export function buildScheduleRows(
  units: ScheduleUnit[],
  studyDays: number,
  dailyMinutes: number,
  restDays: number[],
  startDate: Date = new Date(),
): ScheduleRow[] {
  if (!units.length || studyDays < 1) return [];
  const targetCount = Math.min(studyDays, Math.max(7, units.length * 3));
  const rows: ScheduleRow[] = [];
  let i = 0;
  for (let dayOffset = 0; dayOffset < studyDays && rows.length < targetCount; dayOffset++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + dayOffset);
    if (restDays.includes(d.getDay())) continue;
    const unit = units[i % units.length];
    rows.push({
      scheduled_date: localDateStr(d),
      unit_id: unit.id,
      resource_title: unit.name,
      activity: i % 3 === 2 ? "practice questions" : "review notes",
      estimated_minutes: Math.max(20, Math.floor(dailyMinutes / (i % 2 ? 2 : 1))),
      display_order: i,
    });
    i++;
  }
  return rows;
}

export default function RevisionPlanner() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [year, setYear] = useState(3);
  const [units, setUnits] = useState<Unit[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [minutes, setMinutes] = useState(90);
  const [restDays, setRestDays] = useState<number[]>([0]);
  const [activePlan, setActivePlan] = useState<PlanRow | null>(null);
  const [items, setItems] = useState<PlanItem[]>([]);
  const [planLoading, setPlanLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    void getAcademicYears();
    getUnitsForYear(year).then(setUnits);
  }, [year]);

  const loadActivePlan = useCallback(async () => {
    if (!userId) {
      setActivePlan(null);
      setItems([]);
      setPlanLoading(false);
      return;
    }
    setPlanLoading(true);
    const { data: plan } = await supabase
      .from("revision_plans")
      .select("id, title, exam_date, daily_minutes, rest_days, unit_ids")
      .eq("user_id", userId)
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!plan) {
      setActivePlan(null);
      setItems([]);
      setPlanLoading(false);
      return;
    }
    setActivePlan(plan);
    const { data: planItems } = await supabase
      .from("revision_plan_items")
      .select("id, scheduled_date, resource_title, activity, estimated_minutes, status")
      .eq("plan_id", plan.id)
      .order("scheduled_date")
      .limit(200);
    setItems(planItems || []);
    setPlanLoading(false);
  }, [userId]);

  useEffect(() => {
    void loadActivePlan();
  }, [loadActivePlan]);

  const toggleRestDay = (day: number) => {
    setRestDays((v) => (v.includes(day) ? v.filter((d) => d !== day) : [...v, day]));
  };

  const generate = async (e: FormEvent) => {
    e.preventDefault();
    if (!userId || !date || !selected.length) return;
    if (restDays.length >= 7) {
      toast({ description: "Keep at least one day free for studying.", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const chosen = units.filter((u) => selected.includes(u.id));
      const studyDays = Math.max(1, Math.ceil((new Date(date).getTime() - Date.now()) / 86400000));
      const rows = buildScheduleRows(chosen, studyDays, minutes, restDays);
      if (!rows.length) {
        toast({ description: "Your exam date and rest days leave no study days. Adjust and try again.", variant: "destructive" });
        return;
      }

      const { data: plan, error } = await supabase
        .from("revision_plans")
        .insert({
          user_id: userId,
          title: `Year ${year} revision plan`,
          unit_ids: selected,
          exam_date: date,
          daily_minutes: minutes,
          study_days: studyDays,
          rest_days: restDays,
          activity_types: ["read", "practice"],
        })
        .select("id, title, exam_date, daily_minutes, rest_days, unit_ids")
        .single();
      if (error || !plan) throw error || new Error("Plan could not be created");

      const { data: inserted, error: itemsError } = await supabase
        .from("revision_plan_items")
        .insert(rows.map((r) => ({ ...r, plan_id: plan.id, user_id: userId })))
        .select("id, scheduled_date, resource_title, activity, estimated_minutes, status");
      if (itemsError) throw itemsError;

      setActivePlan(plan);
      setItems(inserted || []);
      toast({ description: "Your revision plan is ready." });
    } catch {
      toast({ description: "Could not build your plan. Please try again.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const endPlan = async () => {
    if (!activePlan) return;
    setEnding(true);
    try {
      const { error } = await supabase.from("revision_plans").update({ active: false }).eq("id", activePlan.id);
      if (error) throw error;
      setActivePlan(null);
      setItems([]);
      setSelected([]);
      toast({ description: "Plan ended. Build a new one whenever you're ready." });
    } catch {
      toast({ description: "Could not end this plan. Please try again.", variant: "destructive" });
    } finally {
      setEnding(false);
    }
  };

  const toggle = async (item: PlanItem) => {
    const status = item.status === "completed" ? "pending" : "completed";
    setItems((v) => v.map((x) => (x.id === item.id ? { ...x, status } : x)));
    try {
      const { error } = await supabase.from("revision_plan_items").update({ status }).eq("id", item.id);
      if (error) throw error;
    } catch {
      setItems((v) => v.map((x) => (x.id === item.id ? { ...x, status: item.status } : x)));
      toast({ description: "Could not update that task. Please try again.", variant: "destructive" });
    }
  };

  const doneCount = items.filter((i) => i.status === "completed").length;
  const today = localDateStr(new Date());
  const nice = (d: string, long = false) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: long ? "long" : "short" });
  const byDay = [...items.reduce((m, i) => m.set(i.scheduled_date, [...(m.get(i.scheduled_date) ?? []), i]), new Map<string, PlanItem[]>())];
  const daysLeft = activePlan?.exam_date ? Math.round((+new Date(`${activePlan.exam_date}T12:00:00`) - +new Date(`${today}T12:00:00`)) / 86400000) : null;

  const shell = (body: ReactNode) => <StudySpace here="/revision-planner" title={activePlan ? activePlan.title : "Exam plan"} lead={activePlan ? undefined : "Choose your units and exam date, and get a day-by-day plan of reading and questions."}>{body}</StudySpace>;
  if (!user) return shell(<Nothing title="Sign in to make a plan" to="/login?redirect=/revision-planner" action="Sign in">Your plan is saved to your account, so you can tick it off on any device.</Nothing>);
  if (planLoading) return shell(<div className="space-y-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>);

  if (activePlan) return shell(<>
    <Figures items={[
      { value: daysLeft === null ? "None" : Math.max(0, daysLeft), label: daysLeft === null ? "exam date" : `days to ${nice(activePlan.exam_date!)}` },
      { value: `${doneCount}/${items.length}`, label: "sessions done" },
      { value: activePlan.daily_minutes ?? 0, label: "minutes a day" },
    ]} />
    <div className="mt-8 flex flex-wrap items-baseline justify-between gap-3">
      <h2 className="font-serif text-2xl font-bold">Your schedule</h2>
      <button type="button" onClick={endPlan} disabled={ending} className="text-sm font-semibold text-muted-foreground hover:text-destructive hover:underline">{ending ? "Ending" : "End this plan"}</button>
    </div>
    {activePlan.rest_days.length > 0 && <p className="mt-1 text-[15px] text-muted-foreground">Rest on {activePlan.rest_days.map((d) => DAY_LABELS[d]).join(", ")}.</p>}
    {items.length ? <div className="mt-1">{byDay.map(([day, list]) => (
      <div key={day} className="grid gap-x-6 border-b border-border py-3 sm:grid-cols-[130px_minmax(0,1fr)]">
        <p className={`pt-1 text-[15px] font-semibold ${day === today ? "text-primary" : day < today ? "text-muted-foreground" : ""}`}>{day === today ? "Today" : nice(day)}</p>
        <div>{list.map((i) => {
          const isDone = i.status === "completed";
          return <button key={i.id} type="button" onClick={() => toggle(i)} aria-pressed={isDone} className="group flex w-full items-start gap-3 py-1.5 text-left">
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${isDone ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50 group-hover:border-primary"}`} aria-hidden>{isDone && <Check className="h-3.5 w-3.5" />}</span>
            <span className="min-w-0"><span className={`block text-[15px] font-semibold leading-snug ${isDone ? "text-muted-foreground line-through" : ""}`}>{i.resource_title}</span><span className="text-[13px] text-muted-foreground">{i.activity}, {i.estimated_minutes} min</span></span>
          </button>;
        })}</div>
      </div>
    ))}</div> : <p className="mt-2 text-[15px] text-muted-foreground">This plan has no sessions. End it and build a new one with more days before the exam.</p>}
  </>);

  return shell(
    <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_320px]">
          <form onSubmit={generate} className="max-w-xl">
            <h2 className="font-serif text-2xl font-bold">Build your plan</h2>
            <label htmlFor="rp-year" className="mt-5 block text-sm font-semibold">Academic year</label>
            <select
              id="rp-year"
              value={year}
              onChange={(e) => { setYear(+e.target.value); setSelected([]); }}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-border bg-background p-2.5"
            >
              {[1, 2, 3, 4, 5, 6].map((y) => <option key={y} value={y}>Year {y}</option>)}
            </select>

            <fieldset className="mt-4">
              <legend className="block text-sm font-semibold">Units</legend>
              <div className="mt-2 grid gap-x-4 sm:grid-cols-2">
                {units.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No units published for Year {year} yet.
                  </p>
                )}
                {units.map((u) => (
                  <label key={u.id} className="flex cursor-pointer items-center gap-2.5 border-b border-border py-2.5 text-[15px] hover:text-primary">
                    <input
                      type="checkbox"
                      checked={selected.includes(u.id)}
                      onChange={() => setSelected((v) => (v.includes(u.id) ? v.filter((x) => x !== u.id) : [...v, u.id]))}
                      className="h-4 w-4 accent-[hsl(var(--primary))]"
                    />
                    {u.name}
                  </label>
                ))}
              </div>
            </fieldset>

            <label htmlFor="rp-date" className="mt-4 block text-sm font-semibold">Exam date</label>
            <input
              id="rp-date"
              type="date"
              min={localDateStr(new Date(Date.now() + 86400000))}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-border bg-background p-2.5"
            />

            <label htmlFor="rp-minutes" className="mt-4 block text-sm font-semibold">Minutes per day</label>
            <input
              id="rp-minutes"
              type="number"
              min="20"
              max="480"
              value={minutes}
              onChange={(e) => setMinutes(+e.target.value)}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-border bg-background p-2.5"
            />

            <fieldset className="mt-4">
              <legend className="block text-sm font-semibold">Rest days</legend>
              <p className="mt-1 text-[13px] text-muted-foreground">No sessions are scheduled on these days.</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DAY_LABELS.map((label, day) => {
                  const active = restDays.includes(day);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleRestDay(day)}
                      aria-pressed={active}
                      className={`min-h-[36px] min-w-[44px] rounded-lg border px-2 text-xs font-semibold transition-colors ${
                        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/40"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <Button disabled={loading || !date || !selected.length} className="mt-6 h-12 rounded-xl px-6 text-base font-bold">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Make my plan"}
            </Button>
          </form>
      <aside className="space-y-5 text-[15px] leading-relaxed max-lg:border-t max-lg:border-border max-lg:pt-8">
        <h2 className="font-serif text-2xl font-bold">How it works</h2>
        <p className="text-muted-foreground">Your units are spread over the days you have, with reading first and questions after. Rest days stay free, and nothing is planned after the exam.</p>
        <p className="text-muted-foreground">Tick each session as you finish it. You can end a plan and build another at any time.</p>
      </aside>
    </div>
  );
}
