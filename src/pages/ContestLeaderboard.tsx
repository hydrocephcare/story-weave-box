import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import ContestFrame, { ContestLoading } from "@/components/ContestFrame";
import { getContestBySlug, loadContestLeaderboard, type ContestRecord, type ContestUniversityResult } from "@/lib/contest-store";
import { updateMetaTags } from "@/lib/seo";

export default function ContestLeaderboard() {
  const { slug = "" } = useParams();
  const [contest, setContest] = useState<ContestRecord | null>(null);
  const [results, setResults] = useState<ContestUniversityResult[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { updateMetaTags({ title: "Contest Leaderboard | OmpathStudy", description: "Published inter-university medical contest results." }); getContestBySlug(slug).then(async (record) => { setContest(record); if (record) setResults(await loadContestLeaderboard(record.id)); }).finally(() => setLoading(false)); }, [slug]);
  if (loading) return <ContestLoading slug={slug} part="leaderboard" title="University leaderboard" />;
  if (!contest) return <Navigate to="/contests" replace />;
  return (
    <ContestFrame slug={slug} contest={contest.title} part="leaderboard" title="University leaderboard" lead="Results appear here once a round has closed and the moderator has published them.">
      {results.length ? (
        <ol className="border-t border-border">
          {results.map((result) => <li key={result.id} className="flex items-center gap-4 border-b border-border py-4">
            <span className={`w-9 shrink-0 font-serif text-2xl font-bold ${result.rank <= 3 ? "text-[hsl(var(--highlight))]" : "text-muted-foreground"}`}>{result.rank}</span>
            <div className="min-w-0 flex-1"><h2 className="font-bold">{result.contest_universities?.name || "University"}</h2><p className="text-sm text-muted-foreground">{[result.contest_rounds?.title, `${result.participant_count} ${result.participant_count === 1 ? "student" : "students"}`].filter(Boolean).join(" · ")}</p></div>
            <div className="shrink-0 text-right"><p className="font-bold">{Number(result.total_points).toFixed(1)} points</p><p className="text-sm text-muted-foreground">{Number(result.average_score).toFixed(1)}% average</p></div>
          </li>)}
        </ol>
      ) : (
        <div className="max-w-2xl">
          <h2 className="font-serif text-2xl font-bold">No results yet</h2>
          <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">The first round has not been marked. The first university on this table could be yours.</p>
          <div className="mt-5 flex flex-wrap gap-2.5"><Link to={`/contests/${slug}/register`} className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Registration</Link><Link to="/mcqs" className="rounded-xl border border-border px-5 py-2.5 font-bold hover:border-primary hover:text-primary">Practise with MCQs</Link></div>
        </div>
      )}
    </ContestFrame>
  );
}
