import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, MessageCircle } from "lucide-react";
import PageBand from "@/components/PageBand";
import { CONTEST_RULES } from "@/lib/contest";
import { updateMetaTags } from "@/lib/seo";
import { loadContestLeaderboard, loadContestPlatform, sortContests, type ContestRecord, type ContestUniversity, type ContestUniversityResult } from "@/lib/contest-store";
import ContestCountdown from "@/components/ContestCountdown";
import { UniBadge } from "@/components/ContestBanner";

const STAGE: Record<string, { label: string }> = {
  live: { label: "Live now" },
  registration: { label: "Registration open" },
  concept: { label: "Coming soon" },
  completed: { label: "Finished" },
  cancelled: { label: "Cancelled" },
};

const STEPS = [
  { title: "Pick your university", copy: "Register with your university and year. One account, one university." },
  { title: "Get confirmed", copy: "You are notified on the site as soon as your entry is confirmed." },
  { title: "Sit the round", copy: "Enter the lobby at the start time. Timed MCQs, scored automatically." },
  { title: "Climb the table", copy: "Your score counts for your university on the public leaderboard." },
];

const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-KE", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Africa/Nairobi" }).format(new Date(iso)) : "");

export default function Contests() {
  const [contests, setContests] = useState<ContestRecord[]>([]);
  const [universities, setUniversities] = useState<ContestUniversity[]>([]);
  const [board, setBoard] = useState<ContestUniversityResult[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [allUnis, setAllUnis] = useState(false);

  useEffect(() => {
    updateMetaTags({
      title: "Inter-University Medical Contest | OmpathStudy",
      description: "Medical students from universities across Kenya compete on one leaderboard. Register with your university, sit timed MCQ rounds and climb the table.",
    });
    loadContestPlatform().then(({ contests: rows, universities: unis }) => {
      // rehearsals and samples are for the organisers, not for students
      const sorted = sortContests(rows.filter((c) => !/\b(sample|example|rehearsal|test)\b/i.test(c.title)));
      setContests(sorted); setUniversities(unis);
      if (sorted[0]) loadContestLeaderboard(sorted[0].id).then((r) => setBoard(r.slice(0, 5))).catch(() => { /* no results yet */ });
    }).catch(() => { /* contests not reachable */ }).finally(() => setLoaded(true));
  }, []);

  const featured = contests[0] ?? null;
  const others = contests.slice(1);
  const stage = STAGE[featured?.stage ?? "concept"] ?? STAGE.concept;
  const slug = featured?.slug ?? "";
  const shareUrl = `https://www.ompathstudy.com/contests/${slug}`;
  const shareText = `${featured?.title ?? "Inter-University Medical Contest"} on Ompath Study. Represent your university: ${shareUrl}`;
  const primary = featured?.stage === "live" ? { to: `/contests/${slug}/lobby`, label: "Enter the lobby" } : featured?.stage === "registration" ? { to: `/contests/${slug}/register`, label: "Register now" } : { to: `/contests/${slug}/briefing`, label: "Read the briefing" };
  const copy = () => navigator.clipboard?.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => { /* clipboard blocked */ });
  const eligible = featured?.universityIds.length ? universities.filter((u) => featured.universityIds.includes(u.id)) : universities;
  const shownUnis = allUnis ? eligible : eligible.slice(0, 12);

  const line = (c: ContestRecord) => [c.startsAt ? `${when(c.startsAt)} EAT` : "", c.subjects.join(", "), c.years.length ? `Year ${c.years.join(", ")}` : ""].filter(Boolean).join(" · ");

  return (
    <div>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Contests" }]}
        title={featured?.title ?? "Inter-University Medical Contest"}
        lead={<>{featured?.subtitle || "Medical students from universities across Kenya compete on one leaderboard."}{featured && <span className="mt-2 block text-sm text-white/70"><b className="font-bold text-white">{stage.label}</b>{line(featured) && ` · ${line(featured)}`}</span>}</>}
        aside={featured && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to={primary.to} className="rounded-full bg-[hsl(var(--highlight))] px-5 py-2.5 font-bold text-[hsl(var(--ink))] hover:opacity-90">{primary.label}</Link>
            <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:border-white hover:bg-white/10"><MessageCircle className="h-4 w-4" aria-hidden /> Share</a>
            <button type="button" onClick={copy} className="inline-flex items-center gap-2 rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:border-white hover:bg-white/10">{copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />} {copied ? "Copied" : "Copy link"}</button>
          </div>
        )}
      />
      <div className="mx-auto max-w-6xl space-y-12 px-5 py-6 sm:py-8">
        {featured?.startsAt && new Date(featured.startsAt).getTime() > Date.now() && <div className="max-w-md rounded-xl bg-[hsl(var(--ink))] p-5 text-white"><ContestCountdown startsAt={featured.startsAt} /></div>}
        {loaded && !contests.length && <p className="text-[15px] text-muted-foreground">No contest is open right now. The next one is announced here. Meanwhile, <Link to="/games" className="font-bold text-primary hover:underline">race a friend on real questions</Link>.</p>}

        <div className="grid gap-12 lg:grid-cols-2">
          <section aria-labelledby="how">
            <h2 id="how" className="font-serif text-2xl font-bold">How it works</h2>
            <ol className="mt-3 border-t border-border">
              {STEPS.map(({ title, copy: text }, i) => <li key={title} className="flex gap-4 border-b border-border py-4"><span className="w-5 shrink-0 font-serif text-xl font-bold text-primary">{i + 1}</span><span><span className="block font-bold">{title}</span><span className="block text-sm leading-relaxed text-muted-foreground">{text}</span></span></li>)}
            </ol>
          </section>
          <section aria-labelledby="table">
            <div className="flex items-baseline justify-between gap-3"><h2 id="table" className="font-serif text-2xl font-bold">University table</h2>{featured && board.length > 0 && <Link to={`/contests/${slug}/leaderboard`} className="text-sm font-bold text-primary hover:underline">Full leaderboard</Link>}</div>
            {board.length ? (
              <ol className="mt-3 border-t border-border">
                {board.map((r) => <li key={r.id} className="flex items-center gap-4 border-b border-border py-3.5"><span className="w-5 shrink-0 font-serif text-xl font-bold text-primary">{r.rank}</span><span className="min-w-0 flex-1 font-semibold">{r.contest_universities?.name ?? "University"}</span><span className="font-bold">{Number(r.average_score).toFixed(1)}%</span></li>)}
              </ol>
            ) : <p className="mt-3 border-t border-border pt-4 text-[15px] text-muted-foreground">Scores appear here once the first round is closed and published.</p>}
          </section>
        </div>

        {featured && eligible.length > 0 && (
          <section aria-labelledby="unis">
            <h2 id="unis" className="font-serif text-2xl font-bold">{featured.universityIds.length ? "Competing universities" : "Represent your university"} <span className="text-base font-normal text-muted-foreground">{eligible.length}</span></h2>
            <p className="mt-1 text-[15px] text-muted-foreground">Choose yours to register.{featured.universityIds.length ? "" : " Not listed? You can add it on the registration form."}</p>
            <ul className="mt-3 grid gap-x-10 border-t border-border sm:grid-cols-2 lg:grid-cols-3">
              {shownUnis.map((u) => <li key={u.id} className="border-b border-border"><Link to={`/contests/${slug}/register?university=${u.slug}`} className="group flex items-center gap-3 py-3"><UniBadge u={u} /><span className="min-w-0 flex-1 font-semibold group-hover:text-primary group-hover:underline">{u.name}</span></Link></li>)}
            </ul>
            {eligible.length > 12 && <button type="button" onClick={() => setAllUnis((v) => !v)} className="mt-4 text-sm font-bold text-primary hover:underline">{allUnis ? "Show fewer" : `Show all ${eligible.length}`}</button>}
          </section>
        )}

        {others.length > 0 && (
          <section aria-labelledby="all">
            <h2 id="all" className="font-serif text-2xl font-bold">More contests</h2>
            <ul className="mt-3 grid gap-x-10 border-t border-border sm:grid-cols-2">
              {others.map((c) => <li key={c.id} className="border-b border-border"><Link to={`/contests/${c.slug}`} className="group block py-3.5"><span className="block font-bold group-hover:text-primary group-hover:underline">{c.title}</span><span className="block text-sm text-muted-foreground">{[(STAGE[c.stage] ?? STAGE.concept).label, line(c)].filter(Boolean).join(" · ")}</span></Link></li>)}
            </ul>
          </section>
        )}

        <section aria-labelledby="fair">
          <h2 id="fair" className="font-serif text-2xl font-bold">Fair play</h2>
          <ul className="mt-3 grid gap-x-10 border-t border-border md:grid-cols-2">{CONTEST_RULES.map((rule) => <li key={rule} className="border-b border-border py-3 text-[15px] leading-relaxed">{rule}</li>)}</ul>
        </section>
      </div>
    </div>
  );
}
