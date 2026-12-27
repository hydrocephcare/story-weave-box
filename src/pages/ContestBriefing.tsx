import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { LockKeyhole, Maximize, MonitorUp, Wifi } from "lucide-react";
import ContestFrame, { ContestLoading } from "@/components/ContestFrame";
import { CONTEST_RULES } from "@/lib/contest";
import { getContestBySlug, loadContestRounds, type ContestRecord, type ContestRound } from "@/lib/contest-store";
import { updateMetaTags } from "@/lib/seo";
import ShareButtons from "@/components/ShareButtons";
import ContestCountdown from "@/components/ContestCountdown";

const checks = [
  { icon: LockKeyhole, label: "Your own account", detail: "You must be signed in to take part." },
  { icon: Wifi, label: "A steady connection", detail: "If you drop off and come back, it is noted." },
  { icon: Maximize, label: "Full screen", detail: "Stay in full screen during a round." },
  { icon: MonitorUp, label: "One device", detail: "You cannot sit a round on two devices at once." },
];

export default function ContestBriefing() {
  const { slug } = useParams();
  const [accepted, setAccepted] = useState(false);
  const [contest, setContest] = useState<ContestRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [rounds, setRounds] = useState<ContestRound[]>([]);

  useEffect(() => {
    updateMetaTags({ title: "Contest Briefing | OmpathStudy", description: "What to expect in the OmpathStudy medical contest: rounds, rules and what you need on the day." });
    if (!slug) { setLoading(false); return; }
    getContestBySlug(slug).then(async (record) => { setContest(record); if (record) setRounds(await loadContestRounds(record.id)); }).finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (!contest) return;
    updateMetaTags({ title: `${contest.title} | OmpathStudy`, description: contest.subtitle || "Register for this OmpathStudy live medical contest.", image: contest.shareImageUrl || undefined, url: `https://www.ompathstudy.com/contests/${contest.slug}/briefing` });
  }, [contest]);

  if (loading) return <ContestLoading slug={slug ?? ""} part="briefing" title="Contest briefing" />;
  if (!contest) return <Navigate to="/contests" replace />;
  const nextRound = rounds.find((round) => ["scheduled", "lobby", "live"].includes(round.status));
  const registering = contest.stage === "registration";
  const facts: [string, string][] = [
    ["Questions", nextRound?.question_count ? String(nextRound.question_count) : "To be announced"],
    ["Time", nextRound ? `${Math.round(nextRound.duration_seconds / 60)} minutes` : "To be announced"],
    ["Who can enter", contest.years.length ? `Year ${contest.years.join(", ")}` : "All years"],
    ["Subjects", contest.subjects.join(", ") || "Medicine"],
  ];

  return (
    <ContestFrame slug={contest.slug} part="briefing" title={contest.title} lead={contest.subtitle || "Read this before you register or enter."}>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-10">
          {contest.shareImageUrl && <img src={contest.shareImageUrl} alt={`${contest.title} poster`} className="max-h-80 w-full rounded-xl object-cover" />}
          <section aria-labelledby="rules">
            <h2 id="rules" className="font-serif text-2xl font-bold">Rules</h2>
            <ol className="mt-3 border-t border-border">
              {CONTEST_RULES.map((rule, index) => <li key={rule} className="flex gap-4 border-b border-border py-3.5 text-[15px] leading-relaxed"><span className="w-5 shrink-0 font-serif text-lg font-bold text-primary">{index + 1}</span><span>{rule}</span></li>)}
            </ol>
          </section>
          <section aria-labelledby="need">
            <h2 id="need" className="font-serif text-2xl font-bold">What you need</h2>
            <ul className="mt-3 grid gap-x-10 border-t border-border sm:grid-cols-2">
              {checks.map(({ icon: Icon, label, detail }) => <li key={label} className="flex gap-3 border-b border-border py-3.5"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden /><span><span className="block font-bold">{label}</span><span className="block text-sm text-muted-foreground">{detail}</span></span></li>)}
            </ul>
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          {nextRound?.starts_at && nextRound.status !== "live" && <ContestCountdown startsAt={nextRound.starts_at} className="rounded-xl bg-[hsl(var(--ink))] p-5" />}
          <dl className="border-t border-border">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-6 border-b border-border py-3 text-[15px]"><dt className="shrink-0 text-muted-foreground">{k}</dt><dd className="text-right font-bold">{v}</dd></div>)}</dl>
          <div>
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" />
              <span className="text-[15px] leading-relaxed">I have read the rules and I know my activity is recorded during a round.</span>
            </label>
            {accepted
              ? <Link to={`/contests/${contest.slug}/${registering ? "register" : "lobby"}`} className="mt-4 block rounded-xl bg-primary px-5 py-2.5 text-center font-bold text-primary-foreground hover:opacity-90">{registering ? "Register" : "Enter the lobby"}</Link>
              : <button disabled className="mt-4 w-full cursor-not-allowed rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground opacity-50">{registering ? "Register" : "Enter the lobby"}</button>}
            <p className="mt-2 text-sm text-muted-foreground">{accepted ? "Nothing is recorded until a round starts." : "Tick the box to go on."}</p>
          </div>
          <ShareButtons url={`https://www.ompathstudy.com/contests/${contest.slug}/briefing`} title={contest.title} description={contest.subtitle} />
        </aside>
      </div>
    </ContestFrame>
  );
}
