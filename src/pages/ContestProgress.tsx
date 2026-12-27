import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import ContestFrame, { ContestLoading } from "@/components/ContestFrame";
import { useAuth } from "@/hooks/useAuth";
import { getContestBySlug, getMyContestRegistration, loadMyContestAdvancements, loadMyContestAppeals, loadMyContestAttempts, submitContestAppeal, type ContestAdvancement, type ContestAppeal, type ContestAttempt, type ContestRegistration } from "@/lib/contest-store";

export default function ContestProgress() {
  const { slug = "" } = useParams(), { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<ContestAdvancement[]>([]), [loading, setLoading] = useState(true), [missing, setMissing] = useState(false), [failed, setFailed] = useState(false);
  const [registration, setRegistration] = useState<ContestRegistration | null>(null), [contestId, setContestId] = useState(""), [attempts, setAttempts] = useState<ContestAttempt[]>([]), [appeals, setAppeals] = useState<ContestAppeal[]>([]);
  const [target, setTarget] = useState(""), [category, setCategory] = useState<ContestAppeal["category"]>("integrity"), [statement, setStatement] = useState(""), [message, setMessage] = useState("");
  useEffect(() => { if (!user || authLoading) return; getContestBySlug(slug).then(async (contest) => { if (!contest) return setMissing(true); setContestId(contest.id); const entry = await getMyContestRegistration(contest.id, user.id); if (!entry) return setMissing(true); setRegistration(entry); const [decisions, attemptRows, appealRows] = await Promise.all([loadMyContestAdvancements(contest.id, entry.id), loadMyContestAttempts(entry.id), loadMyContestAppeals(contest.id)]); setItems(decisions); setAttempts(attemptRows); setAppeals(appealRows); const first = decisions[0] ? `advancement:${decisions[0].id}` : attemptRows[0] ? `attempt:${attemptRows[0].id}` : ""; setTarget(first); }).catch(() => setFailed(true)).finally(() => setLoading(false)); }, [authLoading, slug, user]);
  if (!authLoading && !user) return <Navigate to="/login" replace />;
  if (authLoading || loading) return <ContestLoading slug={slug} part="progress" title="My progress" />;
  if (failed) return <ContestFrame slug={slug} part="progress" title="My progress"><p className="text-[15px]">Your progress did not load. <button type="button" onClick={() => window.location.reload()} className="font-bold text-primary hover:underline">Try again</button></p></ContestFrame>;
  if (missing) return <Navigate to={`/contests/${slug}/lobby`} replace />;
  async function submit() { if (!registration || !target) return; setMessage(""); const [kind, id] = target.split(":"); try { await submitContestAppeal({ contestId, registrationId: registration.id, attemptId: kind === "attempt" ? id : null, advancementId: kind === "advancement" ? id : null, category, statement }); setAppeals(await loadMyContestAppeals(contestId)); setStatement(""); setMessage("Your appeal was submitted for moderator review."); } catch (cause: any) { setMessage(cause?.message || "Appeal could not be submitted."); } }
  const field = "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[15px]";
  return (
    <ContestFrame slug={slug} part="progress" title="My progress" lead="Only you and the contest organisers can see this page.">
      <div className="max-w-3xl space-y-10">
        <section>
          <h2 className="font-serif text-2xl font-bold">Decisions</h2>
          {items.length ? <ul className="mt-3 border-t border-border">{items.map((item) => <li key={item.id} className="border-b border-border py-4"><div className="flex items-baseline justify-between gap-3"><h3 className="font-bold">{item.contest_rounds?.title || "Contest round"}</h3><span className="text-sm font-bold capitalize text-primary">{item.decision}</span></div><p className="mt-1 text-[15px] text-muted-foreground">{item.reason}</p></li>)}</ul>
            : <p className="mt-2 text-[15px] text-muted-foreground">Nothing has been decided yet. You will see it here after your round is marked.</p>}
        </section>
        {(items.length > 0 || attempts.length > 0) && <section>
          <h2 className="font-serif text-2xl font-bold">Appeal a decision</h2>
          <p className="mt-1.5 text-[15px] text-muted-foreground">You can have one open appeal for each attempt or decision. Say exactly what went wrong.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-bold">What is it about?<select value={target} onChange={(e) => setTarget(e.target.value)} className={`mt-1.5 font-normal ${field}`}>{items.map((item) => <option key={item.id} value={`advancement:${item.id}`}>{item.contest_rounds?.title || "Round"} decision</option>)}{attempts.map((attempt) => <option key={attempt.id} value={`attempt:${attempt.id}`}>Attempt, {attempt.status}</option>)}</select></label>
            <label className="text-sm font-bold">Reason<select value={category} onChange={(e) => setCategory(e.target.value as ContestAppeal["category"])} className={`mt-1.5 font-normal ${field}`}><option value="integrity">Integrity</option><option value="score">Score</option><option value="advancement">Advancement</option><option value="technical">Technical</option></select></label>
          </div>
          <label className="mt-4 block text-sm font-bold">What happened?<textarea value={statement} onChange={(e) => setStatement(e.target.value)} maxLength={2000} rows={5} placeholder="At least 20 characters" className={`mt-1.5 font-normal ${field}`} /></label>
          <button disabled={statement.trim().length < 20} onClick={() => void submit()} className="mt-3 rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50">Send appeal</button>
          {message && <p role="status" className="mt-3 text-[15px] font-semibold">{message}</p>}
        </section>}
        {appeals.length > 0 && <section>
          <h2 className="font-serif text-2xl font-bold">Your appeals</h2>
          <ul className="mt-3 border-t border-border">{appeals.map((appeal) => <li key={appeal.id} className="border-b border-border py-4"><div className="flex justify-between gap-3"><span className="font-bold capitalize">{appeal.category}</span><span className="text-sm capitalize text-muted-foreground">{appeal.status}</span></div><p className="mt-1 text-[15px] text-muted-foreground">{appeal.statement}</p>{appeal.resolution && <p className="mt-2 text-[15px]"><b>Answer:</b> {appeal.resolution}</p>}</li>)}</ul>
        </section>}
      </div>
    </ContestFrame>
  );
}
