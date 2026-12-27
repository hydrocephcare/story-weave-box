import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import ContestFrame, { ContestLoading } from "@/components/ContestFrame";
import { useAuth } from "@/hooks/useAuth";
import { getContestBySlug, getMyContestRegistration, loadContestRounds, type ContestRecord, type ContestRegistration, type ContestRound } from "@/lib/contest-store";
import { updateMetaTags } from "@/lib/seo";
import ContestCountdown from "@/components/ContestCountdown";

function formatDuration(seconds: number) {
  const minutes = Math.round(seconds / 60);
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

export default function ContestLobby() {
  const { slug = "" } = useParams();
  const { user, loading: authLoading } = useAuth();
  const [contest, setContest] = useState<ContestRecord | null>(null);
  const [registration, setRegistration] = useState<ContestRegistration | null>(null);
  const [rounds, setRounds] = useState<ContestRound[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    updateMetaTags({ title: "Contest Lobby | OmpathStudy", description: "Check your verified contest admission and upcoming OmpathStudy rounds." });
    if (authLoading || !user) return;
    getContestBySlug(slug).then(async (record) => {
      setContest(record);
      if (!record) return;
      const [entry, roundRows] = await Promise.all([getMyContestRegistration(record.id, user.id), loadContestRounds(record.id)]);
      setRegistration(entry);
      setRounds(roundRows);
    }).catch(() => setError("The lobby did not load.")).finally(() => setLoading(false));
  }, [authLoading, slug, user]);

  if (!authLoading && !user) return <Navigate to="/login" replace />;
  if (authLoading || loading) return <ContestLoading slug={slug} part="lobby" title="Contest lobby" />;
  if (error) return <ContestFrame slug={slug} part="lobby" title="Contest lobby"><p className="text-[15px]">{error} <button type="button" onClick={() => window.location.reload()} className="font-bold text-primary hover:underline">Try again</button></p></ContestFrame>;
  if (!contest) return <Navigate to="/contests" replace />;

  const verified = registration?.status === "verified";
  const liveRound = rounds.find((round) => round.status === "live");
  const scheduledRound = rounds
    .filter((round) => ["scheduled", "lobby"].includes(round.status) && round.starts_at)
    .sort((a, b) => new Date(a.starts_at!).getTime() - new Date(b.starts_at!).getTime())[0];

  return (
    <ContestFrame slug={slug} contest={contest.title} part="lobby" title="Contest lobby" lead="Your entry and the round times. Nothing is recorded here, and your microphone is never used.">
      {liveRound && verified && <section className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[hsl(var(--ink))] p-5 text-white"><div><h2 className="font-serif text-2xl font-bold">{liveRound.title} is live</h2><p className="text-[15px] text-white/75">Your time starts when you open the round.</p></div><Link to={`/contests/${slug}/round/${liveRound.id}`} className="rounded-full bg-[hsl(var(--highlight))] px-5 py-2.5 font-bold text-[hsl(var(--ink))] hover:opacity-90">Enter the round</Link></section>}
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="rounds" className="min-w-0">
          <h2 id="rounds" className="font-serif text-2xl font-bold">Rounds</h2>
          {rounds.length ? <ol className="mt-3 border-t border-border">
            {rounds.map((round) => <li key={round.id} className="flex gap-4 border-b border-border py-4">
              <span className="w-5 shrink-0 font-serif text-xl font-bold text-primary">{round.round_number}</span>
              <div className="min-w-0 flex-1"><p className="font-bold">{round.title}</p><p className="text-sm text-muted-foreground">{formatDuration(round.duration_seconds)} · {round.question_count ? `${round.question_count} questions` : "Questions to be announced"}</p>{round.auto_eliminate && <p className="mt-1 text-sm text-muted-foreground">You are out after leaving the tab {round.tab_switch_limit} times or the window {round.focus_loss_limit} times.</p>}</div>
              <span className="shrink-0 text-sm font-bold capitalize text-muted-foreground">{round.status}</span>
            </li>)}
          </ol> : <p className="mt-2 text-[15px] text-muted-foreground">The rounds have not been announced yet.</p>}
        </section>
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          {!liveRound && scheduledRound?.starts_at && <ContestCountdown startsAt={scheduledRound.starts_at} className="rounded-xl bg-[hsl(var(--ink))] p-5" />}
          <section>
            <h2 className="font-serif text-2xl font-bold">Your entry</h2>
            {!registration ? <><p className="mt-2 text-[15px] text-muted-foreground">You have not registered for this contest.</p><Link to={`/contests/${slug}/register`} className="mt-4 inline-block rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Register</Link></>
              : verified ? <p className="mt-2 text-[15px]"><b>Confirmed.</b> You can go in when the moderator opens the round.</p>
              : <p className="mt-2 text-[15px]"><b className="capitalize">{registration.status}.</b> Your university entry must be confirmed before you can see any questions.</p>}
          </section>
          {!liveRound && !scheduledRound?.starts_at && <p className="text-[15px] text-muted-foreground">The moderator has not set a start date yet.</p>}
        </aside>
      </div>
    </ContestFrame>
  );
}
