import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronRight, Eye, EyeOff, Loader2, RotateCcw, Lock, Clock, Pause, Play } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import OmpathMark from "@/components/ai/OmpathMark";
import TopicRevisionAction from "@/components/TopicRevisionAction";
import { Helmet } from "react-helmet-async";
import { trackAnswer } from "@/lib/answer-tracker";
import { trackEngagement } from "@/lib/analytics";
import { openAI } from "@/lib/aiEvents";
import { isExamLike, resolveMcqSet, shuffleOptions, type McqSetRow } from "@/lib/mcqSet";
import { examUnit, examYear, shortTitle } from "@/lib/examMeta";
import { resourceSeoTitle } from "@/lib/resourceSeoTitle";
import { getSetting } from "@/lib/store";
import { useAccess } from "@/lib/access";
import { Paywall } from "@/components/Paywall";
import { supabase } from "@/integrations/supabase/client";

const LETTERS = "ABCDEF";
const mixOrder = <T,>(a: T[]): T[] => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
function renderSaqNotes(raw: string) {
  const lines = raw.split(/\r?\n/).filter((line) => line.trim() && !/^##?\s*Section B:/i.test(line.trim()));
  const groups: { title: string; lines: string[] }[] = [];
  for (const line of lines) {
    const value = line.trim().replace(/^#{1,4}\s*/, "").replace(/^[-*]\s+/, "").replace(/^\d+\.\s+/, "").replace(/\*\*/g, "").replace(/\*/g, "");
    if (/^SAQ\s*\d+/i.test(value)) groups.push({ title: value, lines: [] });
    else {
      if (!groups.length) groups.push({ title: "Short-answer questions", lines: [] });
      groups[groups.length - 1].lines.push(line);
    }
  }

  const clean = (line: string) => line.trim().replace(/^#{1,4}\s*/, "").replace(/\*\*/g, "").replace(/\*/g, "");
  const cells = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
  const isTableRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);
  const isTableDivider = (line: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);

  return groups.map((group, groupIndex) => {
    const content: React.ReactNode[] = [];
    let i = 0;
    while (i < group.lines.length) {
      const line = group.lines[i];
      if (isTableRow(line)) {
        const tableLines: string[] = [];
        while (i < group.lines.length && (isTableRow(group.lines[i]) || isTableDivider(group.lines[i]))) {
          if (!isTableDivider(group.lines[i])) tableLines.push(group.lines[i]);
          i++;
        }
        if (tableLines.length > 0) {
          const header = cells(tableLines[0]);
          const body = tableLines.slice(1);
          content.push(
            <div key={i} className="my-4 w-full max-w-full overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead className="bg-muted">
                  <tr>{header.map((cell, cellIndex) => <th key={cellIndex} className="border-b border-border px-4 py-3 font-bold text-foreground">{cell}</th>)}</tr>
                </thead>
                <tbody>
                  {body.map((row, rowIndex) => (
                    <tr key={rowIndex} className={rowIndex % 2 === 1 ? "bg-muted/30" : "bg-card"}>
                      {cells(row).map((cell, cellIndex) => <td key={cellIndex} className="border-b border-border/70 px-4 py-3 align-top leading-relaxed text-foreground last:border-b-0">{cell}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        continue;
      }
      i++;
      const value = clean(line).replace(/^[-*]\s+/, "").replace(/^\d+\.\s+/, "");
      if (/^Clinical note:/i.test(value)) {
        content.push(<p key={i} className="rounded-xl bg-muted/60 p-3 text-sm leading-relaxed text-muted-foreground">{value}</p>);
      } else if (/^\s*\d+\.\s+/.test(line)) {
        content.push(<li key={i} className="ml-5 list-decimal py-0.5 pl-1 text-[15px] leading-relaxed text-foreground">{value}</li>);
      } else if (/^\s*[-*]\s+/.test(line)) {
        content.push(<li key={i} className="ml-5 list-disc py-0.5 pl-1 text-[15px] leading-relaxed text-foreground">{value}</li>);
      } else {
        content.push(<p key={i} className="text-[15px] leading-relaxed text-foreground">{value}</p>);
      }
    }
    return (
      <article key={groupIndex} className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">
        <h3 className="font-serif text-lg font-bold text-foreground">{group.title}</h3>
        <div className="mt-3 space-y-2">{content}</div>
      </article>
    );
  });
}

type PracticeSnapshot = {
  qs?: McqSetRow["questions"];
  first?: [number, number][];
  wrong?: [number, number[]][];
  solved?: number[];
  shown?: number[];
  timerMinutes?: number;
  timerStatus?: "idle" | "running" | "paused" | "finished";
  remainingSeconds?: number | null;
  timerEndsAt?: number | null;
  sessionStartedAt?: number | null;
};
const practiceKey = (id: string) => `ompath_mcq_session_${id}`;
function loadPractice(id: string): PracticeSnapshot {
  try { const value = JSON.parse(localStorage.getItem(practiceKey(id)) || "null"); return value && typeof value === "object" ? value : {}; }
  catch { return {}; }
}
function savePractice(id: string, value: PracticeSnapshot) {
  try { localStorage.setItem(practiceKey(id), JSON.stringify(value)); } catch { /* device storage may be unavailable */ }
}
type PracticeRecord = { id: string; score: number; attempted: number; total: number; durationSeconds: number; timerMinutes: number | null; completedAt: number; };
function loadPracticeHistory(id: string): PracticeRecord[] {
  try { const v = JSON.parse(localStorage.getItem(`ompath_mcq_history_${id}`) || "[]"); return Array.isArray(v) ? v : []; }
  catch { return []; }
}

/**
 * A question bank as a reading page. A wrong choice is marked and you may try again; the answer opens when you get it right or tap "Show answer".
 * Your score counts the first try only, so retrying teaches without inflating it.
 */
export function McqPracticeBank({ set, track = true }: { set: McqSetRow; track?: boolean }) {
  const [qs, setQs] = useState(() => loadPractice(set.id).qs || set.questions);
  const access = useAccess();
  const [mcqPaywallEnabled, setMcqPaywallEnabled] = useState(false);
  const [freeRatio, setFreeRatio] = useState(0.25);
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const freeLimit = Math.min(qs.length, Math.max(1, Math.ceil(qs.length * freeRatio)));
  useEffect(() => {
    if (!track) return;
    let active = true;
    Promise.all([getSetting("mcq_paywall_enabled"), getSetting("paywall_free_ratio"), getSetting("mcq_paywall_excluded_ids")]).then(([enabled, ratio, excluded]) => {
      if (!active) return;
      setMcqPaywallEnabled(enabled === "true");
      const parsed = Number(ratio);
      setFreeRatio(Number.isFinite(parsed) ? Math.min(0.9, Math.max(0.05, parsed)) : 0.25);
      try { const ids = JSON.parse(excluded || "[]"); setExcludedIds(Array.isArray(ids) ? ids.map(String) : []); } catch { setExcludedIds([]); }
    }).catch(() => { if (active) setMcqPaywallEnabled(false); });
    return () => { active = false; };
  }, [track]);
  // Lock only after settings and access status have loaded. The MCQ switch controls
  // the preview boundary; subscriptions must also be enabled so checkout has real prices.
  // Admins, active subscribers and explicitly exempt banks retain full access.
  const isLocked = (index: number) =>
    mcqPaywallEnabled &&
    access.subscriptionsEnabled &&
    !access.loading &&
    !access.hasPass &&
    !access.isAdmin &&
    !excludedIds.includes(set.id) &&
    index >= freeLimit;
  const [first, setFirst] = useState<Map<number, number>>(() => new Map(loadPractice(set.id).first || []));          // the first choice made on each question (this is what is scored)
  const [wrong, setWrong] = useState<Map<number, number[]>>(() => new Map(loadPractice(set.id).wrong || []));        // wrong choices already tried, per question
  const [solved, setSolved] = useState<Set<number>>(() => new Set(loadPractice(set.id).solved || []));               // answered correctly (on any try)
  const [shown, setShown] = useState<Set<number>>(() => new Set(loadPractice(set.id).shown || []));                 // answer revealed without solving
  const [only, setOnly] = useState<"all" | "missed">("all");
  const [panelOpen, setPanelOpen] = useState(false);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [showUnlockBar, setShowUnlockBar] = useState(false);
  const lockedPreviewRef = useRef<HTMLDivElement | null>(null);
  const restored = useRef(loadPractice(set.id));
  const [timerMinutes, setTimerMinutes] = useState(() => Math.max(1, Math.min(240, Number(restored.current.timerMinutes) || 10)));
  const [timerStatus, setTimerStatus] = useState<"idle" | "running" | "paused" | "finished">(() => restored.current.timerStatus || "idle");
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() => restored.current.remainingSeconds ?? null);
  const [timerEndsAt, setTimerEndsAt] = useState<number | null>(() => restored.current.timerEndsAt ?? null);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(() => restored.current.sessionStartedAt ?? null);
  const [history, setHistory] = useState<PracticeRecord[]>(() => loadPracticeHistory(set.id));
  const [accountHistorySynced, setAccountHistorySynced] = useState(false);
  const [timerExpanded, setTimerExpanded] = useState(false);
  useEffect(() => {
    if (!track) return;
    let active = true;
    const loadAccountHistory = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!active || !user) return;
      const { data, error } = await supabase
        .from("mcq_practice_attempts")
        .select("session_id, score, attempted, total, duration_seconds, timer_minutes, completed_at")
        .eq("mcq_set_id", set.id)
        .order("completed_at", { ascending: false })
        .limit(20);
      if (!active || error || !data) return;
      setAccountHistorySynced(true);
      const remote: PracticeRecord[] = data.map((row) => ({
        id: row.session_id,
        score: row.score,
        attempted: row.attempted,
        total: row.total,
        durationSeconds: row.duration_seconds,
        timerMinutes: row.timer_minutes,
        completedAt: new Date(row.completed_at).getTime(),
      }));
      setHistory((current) => {
        const merged = new Map<string, PracticeRecord>();
        [...current, ...remote].forEach((item) => merged.set(item.id, item));
        const next = [...merged.values()].sort((a, b) => b.completedAt - a.completedAt).slice(0, 20);
        try { localStorage.setItem(`ompath_mcq_history_${set.id}`, JSON.stringify(next)); } catch { /* best effort */ }
        return next;
      });
    };
    void loadAccountHistory();
    return () => { active = false; };
  }, [set.id, track]);

  const savedRecordForSession = useRef(false);

  const pick = useCallback((i: number, oi: number) => {
    if (isLocked(i)) return;
    if (solved.has(i) || shown.has(i) || (wrong.get(i) ?? []).includes(oi)) return;
    const q = qs[i];
    if (!sessionStartedAt) setSessionStartedAt(Date.now());
    if (!first.has(i)) {
      setFirst((m) => new Map(m).set(i, oi));
      if (track) {
        void trackAnswer({ mcq_set_id: set.id, question_index: i, question_text: q.question, selected_answer: oi, correct_answer: q.correct_answer, is_correct: oi === q.correct_answer }).catch(() => {});
        void trackEngagement("mcq_answer", { course: set.category, resource_type: "mcq", correct: oi === q.correct_answer });
      }
    }
    if (oi === q.correct_answer) setSolved((s) => new Set(s).add(i));
    else setWrong((m) => new Map(m).set(i, [...(m.get(i) ?? []), oi]));
  }, [solved, shown, wrong, first, qs, set.id, set.category, mcqPaywallEnabled, freeLimit, access.hasPass, access.isAdmin, sessionStartedAt, track]);

  const done = new Set([...solved, ...shown]);
  const answered = done.size;
  const correct = [...first].filter(([i, oi]) => qs[i].correct_answer === oi).length;
  const missed = qs.map((_, i) => i).filter((i) => done.has(i) && !(first.get(i) !== undefined && first.get(i) === qs[i].correct_answer));
  const tried = first.size;
  const pct = tried ? Math.round((correct / tried) * 100) : 0;
  const finished = answered === qs.length;
  const timedOut = timerStatus === "finished";
  const attemptFinished = finished || timedOut;
  const elapsedSeconds = timerStatus === "running" && timerEndsAt ? Math.max(0, timerMinutes * 60 - Math.ceil((timerEndsAt - Date.now()) / 1000)) : timerStatus === "paused" || timerStatus === "finished" ? Math.max(0, timerMinutes * 60 - (remainingSeconds ?? 0)) : 0;

  useEffect(() => {
    if (timerStatus !== "running" || !timerEndsAt) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left <= 0) { setTimerStatus("finished"); setTimerEndsAt(null); }
    };
    tick();
    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [timerStatus, timerEndsAt]);

  const remainingToSave = timerStatus === "running" ? null : remainingSeconds;
  useEffect(() => {
    savePractice(set.id, { qs, first: [...first], wrong: [...wrong], solved: [...solved], shown: [...shown], timerMinutes, timerStatus, remainingSeconds: remainingToSave, timerEndsAt, sessionStartedAt });
  }, [set.id, qs, first, wrong, solved, shown, timerMinutes, timerStatus, remainingToSave, timerEndsAt, sessionStartedAt]);

  useEffect(() => {
    if (!attemptFinished || savedRecordForSession.current) return;
    const recordId = `${set.id}-${sessionStartedAt || "untimed"}`;
    if (loadPracticeHistory(set.id).some((item) => item.id === recordId)) { savedRecordForSession.current = true; return; }
    savedRecordForSession.current = true;
    const record: PracticeRecord = {
      id: recordId,
      score: correct,
      attempted: tried,
      total: qs.length,
      durationSeconds: elapsedSeconds,
      timerMinutes: timerStatus === "idle" ? null : timerMinutes,
      completedAt: Date.now(),
    };
    const next = [record, ...loadPracticeHistory(set.id)].slice(0, 20);
    try { localStorage.setItem(`ompath_mcq_history_${set.id}`, JSON.stringify(next)); } catch { /* best effort */ }
    setHistory(next);
    if (!track) return;
    void (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setAccountHistorySynced(true);
      const { error } = await supabase.from("mcq_practice_attempts").insert({
        user_id: user.id,
        mcq_set_id: set.id,
        session_id: recordId,
        score: record.score,
        attempted: record.attempted,
        total: record.total,
        duration_seconds: record.durationSeconds,
        timer_minutes: record.timerMinutes,
        completed_at: new Date(record.completedAt).toISOString(),
      });
      // A duplicate session_id means this exact attempt was already synced.
      if (!error || error.code === "23505") setAccountHistorySynced(true);
      if (error && error.code !== "23505") {
        console.warn("Could not sync MCQ practice history:", error.message);
      }
    })();
  }, [attemptFinished, set.id, sessionStartedAt, correct, tried, qs.length, elapsedSeconds, timerStatus, timerMinutes, track]);

  const startTimer = () => {
    const now = Date.now();
    const left = timerStatus === "paused" && remainingSeconds !== null ? remainingSeconds : timerMinutes * 60;
    setRemainingSeconds(left);
    setTimerEndsAt(now + left * 1000);
    setSessionStartedAt(sessionStartedAt || now);
    setTimerStatus("running");
    savedRecordForSession.current = false;
  };
  const pauseTimer = () => {
    if (!timerEndsAt) return;
    setRemainingSeconds(Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000)));
    setTimerEndsAt(null);
    setTimerStatus("paused");
  };
  const resetAttempt = () => {
    savedRecordForSession.current = false;
    setQs((cur) => shuffleOptions(mixOrder(cur), String(Math.random())));
    setFirst(new Map()); setWrong(new Map()); setSolved(new Set()); setShown(new Set()); setOnly("all");
    setTimerStatus("idle"); setRemainingSeconds(null); setTimerEndsAt(null); setSessionStartedAt(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const formatClock = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
  useEffect(() => {
    if (!finished) return;
    try { localStorage.setItem(`mcq_practice_${set.id}`, JSON.stringify({ score: correct, total: qs.length, at: Date.now() })); } catch { /* storage blocked */ }
  }, [finished, correct, qs.length, set.id]);
  const indices = qs.map((_, i) => i).filter((i) => only === "all" || missed.includes(i));
  const lockedCount = qs.filter((_, i) => isLocked(i)).length;
  useEffect(() => {
    const node = lockedPreviewRef.current;
    if (!node || lockedCount <= 0) { setShowUnlockBar(false); return; }
    const observer = new IntersectionObserver(([entry]) => setShowUnlockBar(entry.isIntersecting), { threshold: 0, rootMargin: "0px 0px -8% 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [lockedCount, qs.length, mcqPaywallEnabled, access.hasPass, access.isAdmin]);

  const unit = examUnit(set.category), year = examYear(set.category, set.title), title = shortTitle(set.title, set.category);
  const reveal = (i: number) => { if (!sessionStartedAt) setSessionStartedAt(Date.now()); setShown((s) => new Set(s).add(i)); };
  const explainMcqWithAi = (q: McqSetRow["questions"][number]) => {
    const verified = set.answer_key_verified === true;
    const options = q.options.map((option, index) => `${LETTERS[index]}. ${option}`).join("\n");
    const prompt = [
      "You are Ompath AI, teaching an MBChB student.",
      "Explain this MCQ from first principles, then show the clinical reasoning and the examination-relevant principle.",
      "Discuss why the best option is correct and why the alternatives are less appropriate. Do not invent facts or option wording.",
      `Question: ${q.question}`,
      `Options:\n${options}`,
      verified
        ? `Verified answer: ${LETTERS[q.correct_answer]} — ${q.options[q.correct_answer]}`
        : "The imported answer key is NOT independently verified. Solve the question independently from the stem and options; do not assume any stored answer is correct. If the question is ambiguous, state that clearly.",
      q.explanation ? `Published rationale${verified ? "" : " (unverified; assess critically)"}: ${q.explanation}` : "No published rationale is supplied.",
    ].join("\n\n");
    openAI(prompt);
  };

  const allShown = shown.size === qs.length;

  const progress = (
    <div>
          <div className="flex items-baseline justify-between"><p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Progress</p><p className="text-sm font-bold tabular-nums">{answered}/{qs.length}</p></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${(answered / qs.length) * 100}%` }} /></div>
          <p className="mt-2 text-sm text-muted-foreground">{tried ? <><strong className={pct >= 60 ? "text-emerald-600 dark:text-emerald-300" : "text-amber-600 dark:text-amber-300"}>{pct}%</strong> right first time</> : "Not started"}</p>
          <div className="mt-3 grid grid-cols-8 gap-1 lg:grid-cols-5">
            {qs.map((q, i) => {
              const f = first.get(i);
              const cls = !done.has(i) ? ((wrong.get(i) ?? []).length ? "text-rose-500" : "text-muted-foreground hover:text-foreground") : f === q.correct_answer ? "bg-emerald-500 text-white" : "bg-rose-500 text-white";
              return <a key={i} href={`#q${i + 1}`} onClick={() => setPanelOpen(false)} className={`flex h-8 items-center justify-center rounded-md text-xs font-bold ${cls}`}>{i + 1}</a>;
            })}
          </div>
          <div className="mt-4 flex gap-4 text-xs font-bold">
            <button type="button" onClick={() => setShown(allShown ? new Set() : new Set(qs.map((_, i) => i).filter((i) => !isLocked(i))))} className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">{allShown ? <EyeOff className="h-3.5 w-3.5" aria-hidden /> : <Eye className="h-3.5 w-3.5" aria-hidden />} {allShown ? "Hide all" : "Reveal all"}</button>
            <button type="button" onClick={resetAttempt} className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground"><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Start over</button>
          </div>
    </div>
  );
  const tone = !tried ? "bg-muted text-foreground" : pct >= 70 ? "bg-emerald-500 text-white" : pct >= 40 ? "bg-amber-500 text-white" : "bg-rose-500 text-white";

  const timerPanel = (
  <section className="mb-5 rounded-2xl border border-border bg-card shadow-sm" aria-label="Practice timer">
    <button type="button" aria-expanded={timerExpanded} onClick={() => setTimerExpanded((v) => !v)} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left">
      <span className="flex items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4 text-primary" /> Timer</span>
      <span className="flex items-center gap-3"><span className="font-mono text-base font-bold tabular-nums">{timerStatus === "idle" ? "Not set" : formatClock(remainingSeconds ?? 0)}</span><ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${timerExpanded ? "rotate-90" : ""}`} /></span>
    </button>
    {timerExpanded && <div className="border-t border-border px-4 pb-4 pt-3">
  
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Clock className="h-5 w-5" /></span>
          <div><p className="text-sm font-bold">Practice timer</p><p className="text-xs text-muted-foreground">Optional · track your answering speed</p></div>
        </div>
        <div className="text-right"><p className={`font-mono text-2xl font-bold tabular-nums ${timerStatus === "finished" ? "text-destructive" : "text-foreground"}`}>{timerStatus === "idle" ? formatClock(timerMinutes * 60) : formatClock(remainingSeconds ?? 0)}</p><p className="text-[11px] text-muted-foreground">{timerStatus === "running" ? "Time remaining" : timerStatus === "paused" ? "Paused" : timerStatus === "finished" ? "Time is up" : "Set your time limit"}</p></div>
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-xs font-semibold text-muted-foreground">Minutes
          <input type="number" min={1} max={240} step={1} disabled={timerStatus !== "idle"} value={timerMinutes} onChange={(e) => setTimerMinutes(Math.max(1, Math.min(240, Number(e.target.value) || 1)))} className="mt-1 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
        </label>
        {timerStatus === "idle" && <button type="button" onClick={startTimer} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground"><Play className="h-4 w-4" /> Start</button>}
        {timerStatus === "running" && <button type="button" onClick={pauseTimer} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-bold"><Pause className="h-4 w-4" /> Pause</button>}
        {timerStatus === "paused" && <button type="button" onClick={startTimer} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground"><Play className="h-4 w-4" /> Resume</button>}
        {(timerStatus === "paused" || timerStatus === "finished") && <button type="button" onClick={() => { setTimerStatus("idle"); setRemainingSeconds(null); setTimerEndsAt(null); setSessionStartedAt(null); savedRecordForSession.current = false; }} className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold"><RotateCcw className="h-4 w-4" /> Reset timer</button>}
      </div>
      {timerStatus !== "idle" && <p className="mt-3 text-xs text-muted-foreground">{tried} answered · {elapsedSeconds ? (elapsedSeconds / 60).toFixed(1) : "0.0"} min elapsed · {elapsedSeconds > 0 ? (tried / (elapsedSeconds / 60)).toFixed(1) : "0.0"} questions/min</p>}
      {timerStatus === "finished" && <div className="mt-3 rounded-xl border border-primary/20 bg-primary/5 p-3"><p className="text-sm font-bold">Time is up — your practice result</p><div className="mt-2 grid grid-cols-3 gap-2 text-center"><div><p className="text-xl font-bold tabular-nums">{correct}/{tried || 0}</p><p className="text-[10px] uppercase text-muted-foreground">Correct</p></div><div><p className="text-xl font-bold tabular-nums">{tried}/{qs.length}</p><p className="text-[10px] uppercase text-muted-foreground">Attempted</p></div><div><p className="text-xl font-bold tabular-nums">{tried && elapsedSeconds ? (tried / (elapsedSeconds / 60)).toFixed(1) : "0.0"}</p><p className="text-[10px] uppercase text-muted-foreground">Questions/min</p></div></div><p className="mt-2 text-xs text-muted-foreground">Your answers are saved on this device. {accountHistorySynced ? "Completed results are also saved to your OmpathStudy account and will appear on your other devices." : "Sign in to sync completed results across your devices."} Start over to begin another attempt.</p></div>}
      {history.length > 0 && <details className="mt-3 border-t border-border pt-3"><summary className="cursor-pointer text-xs font-bold text-muted-foreground">Previous attempts ({history.length})</summary><div className="mt-2 space-y-2">{history.slice(0,5).map((record) => <div key={record.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2 text-xs"><span className="min-w-0 truncate">{new Date(record.completedAt).toLocaleString()}</span><span className="shrink-0 font-bold tabular-nums">{record.score}/{record.total} · {record.durationSeconds ? formatClock(record.durationSeconds) : "Untimed"}</span></div>)}</div></details>}
  
    </div>}
  </section>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 pt-6 sm:pt-8">
      {/* phone: progress lives in a tab on the left edge; tap it to slide the panel out (no block above the questions) */}
      <button type="button" onClick={() => setPanelOpen(true)} aria-label={`Progress: ${answered} of ${qs.length} answered. Tap for details.`} className={`fixed left-0 top-1/2 z-40 -translate-y-1/2 rounded-r-xl px-1.5 py-3 text-[11px] font-extrabold tabular-nums shadow-md lg:hidden ${tone}`} style={{ writingMode: "vertical-rl" }}>
        {answered}/{qs.length}{tried ? ` · ${pct}%` : ""}
      </button>
      {showUnlockBar && lockedCount > 0 && !access.hasPass && !access.isAdmin && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 px-3 sm:px-5">
          <div className="pointer-events-auto mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-background/95 px-4 py-3 shadow-[0_12px_40px_rgba(0,0,0,0.22)] backdrop-blur-md sm:px-5">
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight text-foreground">Unlock all questions</p>
              <p className="mt-0.5 hidden text-xs text-muted-foreground sm:block">Unlock the full bank with an OmpathStudy subscription</p>
            </div>
            <button type="button" onClick={() => setUnlockOpen(true)} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-sm transition hover:brightness-95 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              Unlock access
            </button>
          </div>
        </div>
      )}
      <Dialog open={unlockOpen} onOpenChange={setUnlockOpen}>
        <DialogContent className="max-h-[92dvh] w-[calc(100%-1rem)] max-w-4xl gap-0 overflow-y-auto rounded-2xl border-border bg-background p-0 sm:w-[calc(100%-2rem)]">
          <DialogHeader className="border-b border-border px-5 py-4 text-left sm:px-7">
            <DialogTitle className="font-serif text-xl font-bold sm:text-2xl">Unlock all questions</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">Get full access to all {qs.length} questions in “{title}”, including answer keys and explanations. Choose a plan or redeem an access code. Your current page and progress will be preserved.</DialogDescription>
          </DialogHeader>
          <div className="p-3 sm:p-5">
            <Paywall settings={access.settings} hiddenCount={lockedCount} label="MCQ bank" onUnlocked={(pass) => { access.applyPass(pass); setUnlockOpen(false); }} headline="Unlock all questions" blurb={`Get access to all ${qs.length} questions in this bank, including answers and explanations.`} />
          </div>
        </DialogContent>
      </Dialog>
      <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
        <SheetContent side="left" className="w-[85vw] max-w-xs overflow-y-auto">
          <SheetHeader className="text-left"><SheetTitle className="font-serif">Your progress</SheetTitle><SheetDescription>{title}</SheetDescription></SheetHeader>
          <div className="mt-4">{progress}</div>
        </SheetContent>
      </Sheet>
      <nav className="flex flex-wrap items-center gap-1 text-sm font-semibold text-muted-foreground" aria-label="Breadcrumb">
        <Link to="/mcqs" className="hover:text-foreground">MCQ Library</Link>
        {year && <><ChevronRight className="h-3.5 w-3.5" aria-hidden /><Link to={`/mcqs?year=Year ${year}`} className="hover:text-foreground">Year {year}</Link></>}
        <ChevronRight className="h-3.5 w-3.5" aria-hidden /><Link to={`/mcqs?${year ? `year=Year ${year}&` : ""}unit=${encodeURIComponent(unit)}`} className="hover:text-foreground">{unit}</Link>
      </nav>
      <h1 className="mt-3 font-serif text-3xl font-bold leading-tight sm:text-4xl">{title}</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">{qs.length} questions · pick an answer; retry wrong choices · optional practice timer</p>
      {set.completeness_status === "partial" && <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm leading-relaxed text-amber-800 dark:text-amber-300">This is a partial question set. Only {qs.length} questions are currently available in this published record.</p>}
      {set.answer_key_verified === false && <p className="mt-2 rounded-xl border border-sky-500/25 bg-sky-500/5 px-4 py-3 text-sm leading-relaxed text-sky-800 dark:text-sky-300">The imported answer key has not yet been independently verified. Ompath AI can assess the question and options independently; check the reasoning before relying on the stored key.</p>}

      <div className="mt-6 grid gap-8 lg:grid-cols-[200px_1fr]">
        <aside className="hidden lg:sticky lg:top-20 lg:block lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:pb-4 lg:self-start">
          {progress}
          <div className="mt-6">{timerPanel}</div>
        </aside>

        <div className="min-w-0">
          <div className="mb-5 lg:hidden">{timerPanel}</div>

          {missed.length > 0 && (
            <div className="mb-4 flex gap-4 text-sm font-bold" role="group" aria-label="Show">
              {(["all", "missed"] as const).map((k) => <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(k)} className={only === k ? "text-primary underline underline-offset-4" : "text-muted-foreground hover:text-foreground"}>{k === "all" ? "All questions" : `Missed first time (${missed.length})`}</button>)}
            </div>
          )}
          {(() => {
            const lockedIndices = indices.filter((index) => isLocked(index));
            const firstLockedIndex = lockedIndices[0];
            const visibleLockedQuestions = lockedIndices.map((index) => ({ index, question: qs[index] }));
            return indices.map((i) => {
              const q = qs[i];
              const tries = wrong.get(i) ?? [];
              const open = solved.has(i) || shown.has(i);
              const locked = isLocked(i);

              if (locked && i !== firstLockedIndex) return null;

              if (locked && i === firstLockedIndex) {
                return (
                  <section key="mcq-paywall-section" id="mcq-paywall" className="scroll-mt-24 border-t border-border pt-6">
                    <div className="relative z-10 mx-auto max-w-xl rounded-2xl border border-primary/30 bg-card px-5 py-5 text-center shadow-[0_12px_36px_rgba(0,0,0,0.10)] sm:px-7 sm:py-6 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
                      <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary">
                        <Lock className="h-5 w-5" />
                      </span>
                      <p className="mt-3 text-xs font-bold uppercase tracking-[0.16em] text-primary">Free preview complete</p>
                      <h2 className="mt-1 font-serif text-2xl font-bold leading-tight text-foreground">Unlock all questions</h2>
                      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                        Continue practising with all remaining questions, answer keys and explanations.
                      </p>
                      <button type="button" onClick={() => setUnlockOpen(true)} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-sm transition duration-200 hover:-translate-y-0.5 hover:brightness-95 hover:shadow-md active:translate-y-0 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:w-auto sm:min-w-64">
                        <Lock className="h-4 w-4" /> Unlock all questions
                      </button>
                      <p className="mt-2 text-xs text-muted-foreground">One secure checkout. Your place on this page is preserved.</p>
                    </div>

                    <div ref={lockedPreviewRef} className="relative isolate mt-5 overflow-hidden rounded-2xl border border-border/70 bg-muted/20">
                      <div aria-hidden="true" className="pointer-events-none select-none space-y-0 blur-[2px] opacity-85">
                        {visibleLockedQuestions.map(({ index, question }) => (
                          <article key={index} id={`q${index + 1}`} className="border-b border-border/50 px-4 py-6 last:border-b-0 sm:px-6">
                            <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Question {index + 1} · Member preview</p>
                            <p className="mt-2 font-serif text-lg font-bold leading-snug text-foreground">{question.question}</p>
                            <div className="mt-3 space-y-1">
                              {question.options.slice(0, 4).map((option, optionIndex) => (
                                <div key={optionIndex} className="flex items-center gap-3 px-2 py-2.5 text-sm text-foreground">
                                  <span className="h-5 w-5 shrink-0 rounded-full bg-muted-foreground/25" />
                                  <span>{option}</span>
                                </div>
                              ))}
                            </div>
                          </article>
                        ))}
                      </div>
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/5 via-background/15 to-background/35" />
                      <div className="pointer-events-none absolute left-1/2 top-6 z-10 -translate-x-1/2">
                        <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-border/80 bg-background/90 px-4 py-2 text-xs font-semibold text-foreground shadow-sm backdrop-blur-[2px]">
                          <Lock className="h-3.5 w-3.5" /> Locked questions
                        </span>
                      </div>
                    </div>
                  </section>
                );
              }

              return (
                <article key={i} id={`q${i + 1}`} className="scroll-mt-24 border-t border-border py-6 first:border-t-0 first:pt-0">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Question {i + 1}</p>
                  <h2 className="mt-1.5 font-serif text-lg font-bold leading-snug sm:text-xl">{q.question}</h2>
                  <div className="mt-3 space-y-1" role="group" aria-label={`Options for question ${i + 1}`}>
                    {q.options.map((opt, oi) => {
                      const right = oi === q.correct_answer, was = tries.includes(oi);
                      const style = open ? (right ? "bg-emerald-500/10" : was ? "bg-rose-500/10 text-muted-foreground" : "text-muted-foreground") : was ? "bg-rose-500/10 text-muted-foreground line-through decoration-rose-500/50" : "hover:bg-primary/5";
                      return (
                        <button key={oi} type="button" disabled={open || was} onClick={() => pick(i, oi)} aria-label={`Option ${LETTERS[oi]}: ${opt}${was ? " (not correct)" : ""}`} className={`flex w-full min-w-0 items-start gap-3 rounded-xl border border-border/70 px-3 py-3 text-left text-[15px] leading-relaxed transition-colors ${style} ${open && right ? "border-emerald-500/50" : was ? "border-rose-500/40" : "hover:border-primary/40"}`}>
                          <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${open && right ? "bg-emerald-500 text-white" : was ? "bg-rose-500 text-white" : "bg-muted text-muted-foreground"}`}>{LETTERS[oi]}</span>
                          <span className="flex-1">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {!open ? (
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-3 text-sm">
                      {tries.length > 0 && <span className="font-semibold text-rose-600 dark:text-rose-300">Not quite. Try again.</span>}
                      {tries.length > 0 && <TopicRevisionAction question={q.question} options={q.options} correctAnswer={access.canReveal && set.answer_key_verified === true ? q.options[q.correct_answer] : undefined} explanation={access.canReveal && set.answer_key_verified === true ? q.explanation : undefined} category={set.category} parentTopic={!isExamLike(set) ? set.title : undefined} parentEvidence={!isExamLike(set) ? [set.original_notes?.slice(0, 1200) ?? "", ...set.questions.filter((item) => item.question !== q.question).slice(0, 8).map((item, ri) => `Related question ${ri + 1}: ${item.question}\nOptions: ${item.options.join(" | ")}\nAnswer: ${item.options[item.correct_answer] ?? "Not supplied"}\nRationale: ${item.explanation ?? "Not supplied"}`)].filter(Boolean).join("\n\n") : undefined} compact />}
                      {access.canReveal && <button type="button" onClick={() => explainMcqWithAi(q)} className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline"><OmpathMark className="h-4 w-4" /> {set.answer_key_verified === true ? "Explain with Ompath AI" : "Solve and explain with Ompath AI"}</button>}
                      <button type="button" onClick={() => reveal(i)} className="font-bold text-muted-foreground hover:text-foreground">Show answer</button>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl border border-primary/20 bg-primary/[0.04] p-4">
                      <div className="flex flex-wrap items-center gap-2"><span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${first.get(i) === q.correct_answer ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-primary/10 text-primary"}`}>{first.get(i) === q.correct_answer ? "Correct first time" : solved.has(i) ? "Correct" : "Answer revealed"}</span><span className="text-sm font-bold">Answer {LETTERS[q.correct_answer]}: {q.options[q.correct_answer]}</span></div>
                      {q.explanation && <p className="mt-3 text-[15px] leading-relaxed text-foreground/85">{q.explanation}</p>}
                      <button type="button" onClick={() => explainMcqWithAi(q)} className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"><OmpathMark className="h-4 w-4" /> {set.answer_key_verified === true ? "Explain this with Ompath AI" : "Solve and explain with Ompath AI"}</button>
                      <TopicRevisionAction question={q.question} options={q.options} explanation={access.canReveal && set.answer_key_verified === true ? q.explanation : undefined} correctAnswer={access.canReveal && set.answer_key_verified === true ? q.options[q.correct_answer] : undefined} category={set.category} parentTopic={!isExamLike(set) ? title : undefined} parentEvidence={!isExamLike(set) ? [set.original_notes?.slice(0, 1200) ?? "", ...set.questions.filter((item) => item.question !== q.question).slice(0, 8).map((item, ri) => `Related question ${ri + 1}: ${item.question}\nOptions: ${item.options.join(" | ")}\nAnswer: ${item.options[item.correct_answer] ?? "Not supplied"}\nRationale: ${item.explanation ?? "Not supplied"}`)].filter(Boolean).join("\n\n") : undefined} compact />
                    </div>
                  )}
                </article>
              );
            });
          })()}

          {set.original_notes?.trim() && (
            <section id="short-answer-questions" className="mt-10 border-t-2 border-primary/20 pt-8">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Section B</p>
              <h2 className="mt-1 font-serif text-2xl font-bold text-foreground">Short-answer questions (SAQs)</h2>
              <div className="mt-4 grid gap-4">
                {renderSaqNotes(set.original_notes)}
              </div>
            </section>
          )}

          {attemptFinished && (
            <section className="border-t border-border pt-8 text-center">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Bank complete</p>
              <p className="mt-1 font-serif text-3xl font-bold tabular-nums">{correct} / {qs.length} <span className="text-lg text-muted-foreground">({Math.round((correct / qs.length) * 100)}% first time)</span></p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {missed.length > 0 && <button type="button" onClick={() => { setOnly("missed"); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground">Review the {missed.length} I missed</button>}
                <button type="button" onClick={() => window.location.reload()} className="rounded-full px-5 py-2.5 text-sm font-bold text-primary hover:underline">Start again</button>
                <Link to={`/mcqs?${year ? `year=Year ${year}&` : ""}unit=${encodeURIComponent(unit)}`} className="rounded-full px-5 py-2.5 text-sm font-bold text-primary hover:underline">More in {unit}</Link>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

/** /mcqs/:id : a practice bank. Timed exams are handed to the exam page. */
export default function McqSet() {
  const { id, questionNumber } = useParams();
  const [searchParams] = useSearchParams();
  const viewMcq = searchParams.get("view") === "mcq";
  const [set, setSet] = useState<McqSetRow | null | undefined>(undefined);
  useEffect(() => { let live = true; setSet(undefined); if (id) resolveMcqSet(id).then((s) => live && setSet(s)); return () => { live = false; }; }, [id]);
  useEffect(() => {
    if (!set || !questionNumber) return;
    const index = Number(questionNumber);
    if (!Number.isInteger(index) || index < 1) return;
    const target = document.getElementById(`q${index}`);
    if (target) window.setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  }, [set, questionNumber]);
  const title = useMemo(() => (set ? shortTitle(set.title, set.category) : ""), [set]);
  if (set === undefined) return <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading" /></div>;
  if (!set) return <Navigate to="/mcqs" replace />;
  if (id && set.slug && id !== set.slug && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return <Navigate to={`/mcqs/${set.slug}${viewMcq ? "?view=mcq" : ""}`} replace />;
  if (isExamLike(set) && !viewMcq) return <Navigate to={`/exams/${(set.slug || set.id)}/start`} replace />;
  return (
    <div className="min-h-screen bg-background">
      <Helmet><title>{resourceSeoTitle(set.title, set.slug, set.category, "MCQs")}</title><meta name="description" content={`${set.questions.length} practice questions with explanations: ${title}.`} /></Helmet>
      <McqPracticeBank key={set.id} set={set} />
    </div>
  );
}
