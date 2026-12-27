import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Check } from "lucide-react";
import PageBand from "@/components/PageBand";
import PictureRow, { MoreButton, rowGrid } from "@/components/PictureRow";
import { photoFor } from "@/components/UnitTile";
import { usePictures } from "@/lib/pictures";
import { shortTitle } from "@/lib/examMeta";
import {
  classifyContentType, getSemestersForYear, getTopicsForUnit, getUnitBySlug, getUnitResources, resourcePath,
  type SyllabusTopic, type Unit, type UnitResource,
} from "@/lib/academic";
import { getTopicProgress, setTopicProgress, type TopicProgress } from "@/lib/study";
import { useAuth } from "@/hooks/useAuth";
import { SITE_URL } from "@/lib/seo";
import { toast } from "@/hooks/use-toast";
import { getCourseOutlineForUnit } from "@/data/courseOutlines";
import Year4CurriculumNotes from "@/components/Year4CurriculumNotes";
import ContinueReading from "@/components/ContinueReading";

const H2 = "font-serif text-2xl font-bold";
const newest = (list: UnitResource[]) => [...list].sort((a, b) => +new Date(b.updated_at || b.created_at) - +new Date(a.updated_at || a.created_at));

/** A list of the unit's material, newest first, each with its own picture. */
function Rows({ list, first = 24 }: { list: UnitResource[]; first?: number }) {
  const [n, setN] = useState(first);
  const article = usePictures("article"), mcq = usePictures("mcq"), flashcard = usePictures("flashcard"), essay = usePictures("essay");
  const picture = (r: UnitResource) => (r.kind === "mcq" ? mcq : r.kind === "flashcard" ? flashcard : r.kind === "paper" ? essay?.(r.id) ? essay : mcq : article)?.(r.id) ?? null;
  return <>
    <ul className={`mt-1 ${rowGrid}`}>
      {newest(list).slice(0, n).map((r) => <li key={`${r.kind}-${r.id}`} className="min-w-0"><PictureRow to={resourcePath(r)} title={shortTitle(r.title, "")} picture={picture(r)} detail={[classifyContentType(r), /^(?:19|20)\d\d/.test(String(r.exam_year)) ? r.exam_year : "", new Date(r.updated_at || r.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })].filter(Boolean).join(" · ")} /></li>)}
    </ul>
    {first > 6 && <MoreButton left={list.length - n} onClick={() => setN((v) => v + 40)} />}
  </>;
}

export default function UnitPage() {
  const { yearNumber, unitSlug } = useParams();
  const year = Number(yearNumber);
  const { user } = useAuth();
  const [tab, setTab] = useState<string>("Overview");
  const [unit, setUnit] = useState<Unit | null>(null);
  const [semesterLabel, setSemesterLabel] = useState<string | null>(null);
  const [topics, setTopics] = useState<SyllabusTopic[]>([]);
  const [resources, setResources] = useState<UnitResource[]>([]);
  const [topicProgress, setTopicProgressState] = useState<TopicProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const found = await getUnitBySlug(year, String(unitSlug));
        if (!alive) return;
        setUnit(found);
        if (!found) { setLoading(false); return; }
        const [t, r, tp, semesters] = await Promise.all([
          getTopicsForUnit(found.id),
          getUnitResources(found),
          getTopicProgress(user?.id ?? null),
          getSemestersForYear(year).catch(() => []),
        ]);
        if (!alive) return;
        const currentSemester = semesters.find((item) => item.id === found.semester_id);
        setSemesterLabel(currentSemester?.title || (currentSemester ? "Semester " + currentSemester.semester_number : null));
        setTopics(t);
        setResources(r);
        setTopicProgressState(tp);
      } catch {
        if (alive) setError("We could not load this unit. Please refresh to try again.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [year, unitSlug, user?.id]);

  const byType = useMemo(() => {
    const groups: Record<string, UnitResource[]> = {};
    for (const r of resources) (groups[classifyContentType(r)] ||= []).push(r);
    return groups;
  }, [resources]);

  const notes = [...(byType["Notes"] || []), ...(byType["Revision Guide"] || []), ...(byType["Course Outline"] || [])];
  const curriculumOutline = year === 4 && unit ? getCourseOutlineForUnit(year, unit) : null;
  const completedTopics = topicProgress.filter((t) => t.status === "completed").map((t) => t.topic_id);
  const progressPercent = topics.length
    ? Math.round((topics.filter((t) => completedTopics.includes(t.id)).length / topics.length) * 100)
    : 0;

  const toggleTopic = async (topic: SyllabusTopic) => {
    if (!user) return;
    const previous = topicProgress;
    const isDone = completedTopics.includes(topic.id);
    const next = isDone ? "not_started" : "completed";
    setTopicProgressState((prev) => {
      const rest = prev.filter((p) => p.topic_id !== topic.id);
      return [...rest, { topic_id: topic.id, status: next, confidence_level: isDone ? 0 : 3, correct_answers: 0, attempted_questions: 0 }];
    });
    try {
      await setTopicProgress(user.id, topic.id, { status: next, completed_at: isDone ? null : new Date().toISOString() });
    } catch {
      setTopicProgressState(previous);
      toast({ description: "Could not save your progress. Please try again.", variant: "destructive" });
    }
  };

  const crumbs = [{ label: "Home", to: "/" }, { label: `Year ${year || 1}`, to: `/year/${year || 1}` }];
  if (loading) return <main><PageBand crumbs={crumbs} title="Loading the unit" /><div className={`mx-auto max-w-6xl px-5 py-8 ${rowGrid}`} aria-busy="true">{Array.from({ length: 8 }, (_, i) => <div key={i} className="flex items-center gap-3.5 border-b border-border py-3"><span className="h-14 w-14 animate-pulse rounded-lg bg-muted" /><span className="h-4 flex-1 animate-pulse rounded bg-muted" /></div>)}</div></main>;
  if (error || !unit) return (
    <main>
      {!error && <Helmet><meta name="robots" content="noindex, follow" /></Helmet>}
      <PageBand crumbs={crumbs} title={error ? "The unit did not load" : "Unit not found"} lead={error ? "Check your connection, then try again." : "This unit is not published yet."} />
      <p className="mx-auto max-w-6xl px-5 py-8">{error ? <button type="button" onClick={() => window.location.reload()} className="font-bold text-primary underline">Try again</button> : <Link to={`/year/${year || 1}`} className="font-bold text-primary hover:underline">See every Year {year || 1} unit</Link>}</p>
    </main>
  );

  const canonical = `${SITE_URL}/year/${year}/unit/${unit.slug}`;
  const title = `${unit.name}: Year ${year} Notes, Past Papers & MCQs | OmpathStudy`;
  const description =
    (unit.description || `Year ${year} ${unit.name} notes, CATs, end-semester exams, past papers, MCQ papers, SAQs, LAQs and flashcards.`).slice(0, 155);

  const of = (...types: string[]) => types.flatMap((t) => byType[t] || []);
  const groups: { id: string; label: string; list: UnitResource[] }[] = [
    { id: "Notes", label: "Notes", list: notes },
    { id: "Questions", label: "MCQs", list: of("MCQ Bank", "MCQ Paper") },
    { id: "Papers", label: "Past papers and CATs", list: of("Past Paper", "CAT", "End-semester Exam") },
    { id: "Written", label: "Written questions", list: of("SAQ Practice", "LAQ Practice") },
    { id: "Exams", label: "Timed exams", list: of("Timed Exam") },
    { id: "Flashcards", label: "Flashcards", list: of("Flashcards") },
  ].filter((g) => g.list.length > 0 || (g.id === "Notes" && curriculumOutline));
  const tabs = [{ id: "Overview", label: "Overview", count: undefined as number | undefined }, ...groups.map((g) => ({ id: g.id, label: g.label, count: g.list.length || undefined })), ...(topics.length ? [{ id: "Syllabus", label: "Syllabus", count: topics.length as number | undefined }] : [])];
  const current = groups.find((g) => g.id === tab);
  const show = (id: string) => { setTab(id); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <main>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={canonical} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={canonical} />
        <meta name="twitter:card" content="summary" />
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "OmpathStudy", item: SITE_URL },
              { "@type": "ListItem", position: 2, name: `Year ${year}`, item: `${SITE_URL}/year/${year}` },
              { "@type": "ListItem", position: 3, name: unit.name, item: canonical },
            ],
          })}
        </script>
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Course",
            name: unit.name,
            description,
            courseCode: unit.course_code || undefined,
            educationalLevel: `Year ${year}`,
            provider: { "@type": "Organization", name: "OmpathStudy", url: SITE_URL },
          })}
        </script>
      </Helmet>

      <PageBand
        crumbs={[...crumbs, { label: unit.name }]} title={unit.name} photo={photoFor(unit.name) || undefined}
        lead={unit.description || [`Year ${year}`, semesterLabel, unit.course_code].filter(Boolean).join(", ")}
        tabsLabel="Sections" tabs={tabs.map((t, i) => ({ value: i, label: t.label, count: t.count }))} tab={Math.max(0, tabs.findIndex((t) => t.id === tab))} onTab={(i) => setTab(tabs[i ?? 0].id)}
      />
      <div className="mx-auto max-w-6xl space-y-12 px-5 py-6 sm:py-8">
        {tab === "Syllabus" ? (
          <section>
            <h2 className={H2}>Syllabus <span className="font-sans text-base font-normal text-muted-foreground">{progressPercent}% studied</span></h2>
            {!user && <p className="mt-1 text-muted-foreground"><Link to={`/login?redirect=${encodeURIComponent(`/year/${year}/unit/${unit.slug}`)}`} className="font-semibold text-primary hover:underline">Sign in</Link> to tick off what you have studied.</p>}
            <ul className={`mt-2 ${rowGrid}`}>
              {topics.map((t) => {
                const done = completedTopics.includes(t.id);
                return (
                  <li key={t.id} className="flex items-start gap-3 border-b border-border py-3.5">
                    {user && <button type="button" onClick={() => toggleTopic(t)} aria-pressed={done} aria-label={`${t.title}: ${done ? "studied" : "mark as studied"}`} className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${done ? "border-primary bg-primary text-primary-foreground" : "border-input hover:border-primary"}`}>{done && <Check className="h-4 w-4" aria-hidden />}</button>}
                    <span className="min-w-0"><span className="block text-[15px] font-semibold leading-snug">{t.title}</span>{t.description && <span className="mt-0.5 block text-[13px] text-muted-foreground">{t.description}</span>}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : current ? (
          <>
            {current.id === "Notes" && curriculumOutline && <Year4CurriculumNotes outline={curriculumOutline} articles={notes} />}
            {current.list.length > 0 && <section><h2 className={H2}>{current.id === "Notes" && curriculumOutline ? "All notes" : current.label} <span className="font-sans text-base font-normal text-muted-foreground">{current.list.length}</span></h2><Rows key={current.id} list={current.list} /></section>}
          </>
        ) : (
          <>
            <ContinueReading noteIds={new Set(notes.map((r) => r.id))} />
            {groups.filter((g) => g.list.length).map((g) => (
              <section key={g.id} aria-label={g.label}>
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className={H2}>{g.label}</h2>
                  {g.list.length > 6 && <button type="button" onClick={() => show(g.id)} className="shrink-0 text-[15px] font-semibold text-primary hover:underline">All {g.list.length}</button>}
                </div>
                <Rows list={g.list} first={6} />
              </section>
            ))}
            {!resources.length && <p className="py-6 text-center text-muted-foreground">Nothing has been added to this unit yet. <Link to="/contribute" className="font-semibold text-primary hover:underline">Add a past paper</Link> to start it.</p>}
            {unit.learning_objectives && <section className="max-w-3xl"><h2 className={H2}>Learning objectives</h2><p className="mt-2 whitespace-pre-line text-muted-foreground">{unit.learning_objectives}</p></section>}
            {unit.exam_information && <section className="max-w-3xl"><h2 className={H2}>About the exam</h2><p className="mt-2 whitespace-pre-line text-muted-foreground">{unit.exam_information}</p></section>}
          </>
        )}
      </div>
    </main>
  );
}
