import { FormEvent, useEffect, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import ContestFrame, { ContestLoading } from "@/components/ContestFrame";
import { useAuth } from "@/hooks/useAuth";
import { CONTEST_RULES } from "@/lib/contest";
import { getContestBySlug, getMyContestRegistration, loadContestPlatform, loadContestRounds, loadMyContestAttempts, proposeContestUniversity, registerForContest, type ContestAttempt, type ContestRecord, type ContestRegistration, type ContestRound, type ContestUniversity } from "@/lib/contest-store";
import { updateMetaTags } from "@/lib/seo";
import ContestCountdown from "@/components/ContestCountdown";
import ContestCalendarActions from "@/components/ContestCalendarActions";

export default function ContestRegistrationPage() {
  const { slug = "" } = useParams();
  const [search] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const [contest, setContest] = useState<ContestRecord | null>(null);
  const [universities, setUniversities] = useState<ContestUniversity[]>([]);
  const [registration, setRegistration] = useState<ContestRegistration | null>(null);
  const [rounds, setRounds] = useState<ContestRound[]>([]);
  const [attempts, setAttempts] = useState<ContestAttempt[]>([]);
  const [universityId, setUniversityId] = useState("");
  const [newUniversityName, setNewUniversityName] = useState("");
  const [newUniversityAbbreviation, setNewUniversityAbbreviation] = useState("");
  const [studyYear, setStudyYear] = useState("3");
  const [representation, setRepresentation] = useState<"individual" | "university_team">("individual");
  const [teamName, setTeamName] = useState("");
  const [teamRole, setTeamRole] = useState<"captain" | "member">("member");
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    updateMetaTags({ title: "Contest Registration | OmpathStudy", description: "Register for an OmpathStudy inter-university medical contest." });
    Promise.all([getContestBySlug(slug), loadContestPlatform()]).then(async ([record, platform]) => {
      setContest(record);
      // the year in the form must be one this contest accepts
      if (record?.years.length) setStudyYear((y) => (record.years.map(String).includes(y) ? y : String(record.years[0])));
      const allowed = record?.universityIds ?? [];
      const list = allowed.length ? platform.universities.filter((u) => allowed.includes(u.id)) : platform.universities;
      setUniversities(list);
      const wanted = list.find((u) => u.slug === search.get("university"));
      if (wanted) setUniversityId((cur) => cur || wanted.id);
      if (record) {
        setRounds(await loadContestRounds(record.id));
        if (user) { const entry = await getMyContestRegistration(record.id, user.id); setRegistration(entry); if (entry) setAttempts(await loadMyContestAttempts(entry.id)); }
      }
    }).catch(() => setFailed(true)).finally(() => setLoading(false));
  }, [slug, user]);

  if (!authLoading && !user) return <Navigate to="/login" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!contest || !user || !universityId || !accepted) return;
    setSaving(true); setError("");
    try {
      let selectedUniversityId = universityId;
      if (universityId === "__new__") {
        if (newUniversityName.trim().length < 3) throw new Error("Enter your university's full name.");
        const proposed = await proposeContestUniversity(newUniversityName, newUniversityAbbreviation);
        selectedUniversityId = proposed.id;
      }
      setRegistration(await registerForContest({ contestId: contest.id, userId: user.id, universityId: selectedUniversityId, studyYear: Number(studyYear), representation, teamName, teamRole }));
    } catch (cause: any) {
      setError(cause?.code === "23505" ? "You are already registered for this contest." : cause?.message || "Registration failed.");
    } finally { setSaving(false); }
  }

  if (loading || authLoading) return <ContestLoading slug={slug} part="register" title="Contest registration" />;
  if (failed) return <ContestFrame slug={slug} part="register" title="Contest registration"><p className="text-[15px]">Registration did not load. <button type="button" onClick={() => window.location.reload()} className="font-bold text-primary hover:underline">Try again</button></p></ContestFrame>;
  if (!contest) return <Navigate to="/contests" replace />;
  const isOpen = contest.stage === "registration";
  const nextRound = rounds.filter((round) => ["scheduled", "lobby"].includes(round.status) && round.starts_at).sort((a, b) => new Date(a.starts_at!).getTime() - new Date(b.starts_at!).getTime())[0];
  const latestResult = attempts.find((attempt) => attempt.status === "submitted" && attempt.score !== null);
  const resultRound = latestResult ? rounds.find((round) => round.id === latestResult.round_id) : null;

  const field = "mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[15px] font-normal";
  const lobby = `https://www.ompathstudy.com/contests/${slug}/lobby`;
  const calendar = nextRound?.starts_at && <ContestCalendarActions title={`${contest.title}: ${nextRound.title}`} startsAt={nextRound.starts_at} endsAt={nextRound.ends_at} details={`Your Ompath Study contest. Sign in early and open the lobby: ${lobby}`} location={lobby} />;

  return (
    <ContestFrame slug={slug} contest={contest.title} part="register" title={registration ? "You are registered" : "Register"} lead={contest.title}>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        {registration ? <section className="min-w-0">
          <dl className="border-t border-border">
            <div className="flex justify-between gap-6 border-b border-border py-3.5"><dt className="text-muted-foreground">University</dt><dd className="text-right font-bold">{registration.contest_universities?.name || "Waiting for review"}</dd></div>
            <div className="flex justify-between gap-6 border-b border-border py-3.5"><dt className="text-muted-foreground">Entry</dt><dd className="text-right font-bold capitalize">{registration.status}</dd></div>
          </dl>
          <p className="mt-4 text-[15px] text-muted-foreground">{registration.status === "verified" ? "You are confirmed. Go to the lobby at the start time." : "Your university has to be confirmed before you can sit a round. We tell you on the site when it is done."}</p>
          <div className="mt-5 flex flex-wrap gap-2.5"><Link to={`/contests/${slug}/lobby`} className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Open the lobby</Link><Link to={`/contests/${slug}/progress`} className="rounded-xl border border-border px-5 py-2.5 font-bold hover:border-primary hover:text-primary">My progress</Link></div>
          {latestResult && resultRound?.results_visible && <div className="mt-10"><h2 className="font-serif text-2xl font-bold">Your result: {latestResult.score}%</h2><p className="mt-1 text-[15px] text-muted-foreground">{resultRound.title}{latestResult.submitted_at && `, handed in ${new Date(latestResult.submitted_at).toLocaleString("en-KE")}`}</p><Link to={`/contests/${slug}/certificate/${latestResult.id}`} className="mt-4 inline-block rounded-xl border border-border px-5 py-2.5 font-bold hover:border-primary hover:text-primary">Open your certificate</Link></div>}
        </section> : !isOpen ? <section className="min-w-0">
          <h2 className="font-serif text-2xl font-bold">Registration is not open</h2>
          <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">Dates and who can enter are announced here before it opens.</p>
          <div className="mt-5 flex flex-wrap gap-2.5"><Link to={`/contests/${slug}/briefing`} className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Read the briefing</Link><Link to="/mcqs" className="rounded-xl border border-border px-5 py-2.5 font-bold hover:border-primary hover:text-primary">Practise with MCQs</Link></div>
        </section> : <form onSubmit={submit} className="min-w-0 space-y-5">
          <label className="block text-sm font-bold">University<select required value={universityId} onChange={(e) => setUniversityId(e.target.value)} className={field}><option value="">Choose your university</option>{universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}{!(contest.universityIds?.length) && <option value="__new__">My university is not listed</option>}</select></label>
          {universityId === "__new__" && <div className="space-y-4 border-l-2 border-primary pl-4">
            <p className="text-[15px] text-muted-foreground">You can register now. We check the university before your entry is confirmed.</p>
            <label className="block text-sm font-bold">Full university name<input required minLength={3} maxLength={140} value={newUniversityName} onChange={(e) => setNewUniversityName(e.target.value)} placeholder="Kenya Methodist University" className={field} /></label>
            <label className="block text-sm font-bold">Short name <span className="font-normal text-muted-foreground">(optional)</span><input maxLength={16} value={newUniversityAbbreviation} onChange={(e) => setNewUniversityAbbreviation(e.target.value)} placeholder="KeMU" className={field} /></label>
          </div>}
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-bold">Year of study<select value={studyYear} onChange={(e) => setStudyYear(e.target.value)} className={field}>{(contest.years.length ? contest.years : [1, 2, 3, 4, 5, 6]).map((year) => <option key={year} value={year}>Year {year}</option>)}</select></label>
            <label className="block text-sm font-bold">Entering as<select value={representation} onChange={(e) => setRepresentation(e.target.value as typeof representation)} className={field}><option value="individual">One student</option><option value="university_team">A university team</option></select></label>
            {representation === "university_team" && <><label className="block text-sm font-bold">Team name<input required minLength={2} maxLength={80} value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="MKU Haematology Team" className={field} /></label><label className="block text-sm font-bold">Your role<select value={teamRole} onChange={(e) => setTeamRole(e.target.value as typeof teamRole)} className={field}><option value="member">Team member</option><option value="captain">Team captain</option></select></label></>}
          </div>
          <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-relaxed"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" /><span>I accept the contest rules.</span></label>
          {error && <p role="alert" className="text-[15px] font-semibold text-destructive">{error}</p>}
          <button disabled={saving || !accepted || !universityId || (universityId === "__new__" && newUniversityName.trim().length < 3) || (representation === "university_team" && teamName.trim().length < 2)} className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50">{saving ? "Registering…" : "Register"}</button>
        </form>}
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          {nextRound?.starts_at && <ContestCountdown startsAt={nextRound.starts_at} className="rounded-xl bg-[hsl(var(--ink))] p-5" />}
          {calendar}
          <section><h2 className="font-serif text-2xl font-bold">Main rules</h2><ul className="mt-3 border-t border-border">{CONTEST_RULES.slice(0, 3).map((rule) => <li key={rule} className="border-b border-border py-3 text-[15px] leading-relaxed">{rule}</li>)}</ul><Link to={`/contests/${slug}/briefing`} className="mt-3 inline-block text-sm font-bold text-primary hover:underline">All the rules</Link></section>
        </aside>
      </div>
    </ContestFrame>
  );
}
