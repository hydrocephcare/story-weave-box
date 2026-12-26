import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Check } from "lucide-react";
import PageBand from "@/components/PageBand";
import PictureRow, { MoreButton, rowGrid } from "@/components/PictureRow";
import { shortTitle } from "@/lib/examMeta";
import { useAccess } from "@/lib/access";
import { useAuth } from "@/hooks/useAuth";
import {
  getAcademicYears, getSemestersForYear, getTopicsForUnit, getUnitsForYear,
  getUnitResources, resolveRevisionTopic, resourcePath, type AcademicYear, type Semester, type SyllabusTopic,
  type Unit, type UnitResource,
} from "@/lib/academic";
import { Paywall } from "@/components/Paywall";
import { getTopicProgress, setTopicProgress } from "@/lib/study";
import AiTopicOverview from "@/components/AiTopicOverview";
import { searchPublishedArticles } from "@/lib/store";

const GROUPS: { kind: string; label: string }[] = [
  { kind: "article", label: "Notes" }, { kind: "mcq", label: "MCQs" }, { kind: "essay", label: "Written questions" }, { kind: "paper", label: "Past papers" }, { kind: "exam", label: "Timed exams" }, { kind: "flashcard", label: "Flashcards" },
];
const H2 = "font-serif text-2xl font-bold";
const field = "h-11 w-full rounded-lg border border-input bg-background px-3 text-[15px]";

function topicMatches(topic: SyllabusTopic, query: string) {
  if (!query) return true;
  const haystack = [topic.title, topic.description, topic.learning_objectives].filter(Boolean).join(" ").toLowerCase();
  return haystack.includes(query.toLowerCase());
}

export default function RevisionPack() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const access = useAccess();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [year, setYear] = useState<number | "all">(Number(params.get("year")) || "all");
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [semester, setSemester] = useState<number | "all">("all");
  const [units, setUnits] = useState<Unit[]>([]);
  const [selectedUnit, setSelectedUnit] = useState<Unit | null>(null);
  const [topics, setTopics] = useState<SyllabusTopic[]>([]);
  const [resources, setResources] = useState<UnitResource[]>([]);
  const [topicSearchNotes, setTopicSearchNotes] = useState<{ id: string; title: string }[]>([]);
  const [query, setQuery] = useState(params.get("topic") || params.get("q") || "");
  const [loading, setLoading] = useState(true);
  const [unitLoading, setUnitLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [completedTopics, setCompletedTopics] = useState<string[]>([]);
  const [resolvedTopicId, setResolvedTopicId] = useState<string | null>(null);
  const requestedUnit = params.get("unit") || "";
  const deepLinkTopic = params.get("topic") || params.get("q") || "";

  useEffect(() => {
    let alive = true;
    if (user?.id) {
      getTopicProgress(user.id)
        .then((rows) => { if (alive) setCompletedTopics(rows.filter((row) => row.status === "completed").map((row) => row.topic_id)); })
        .catch(() => { if (alive) setCompletedTopics([]); });
    } else {
      try {
        const saved = JSON.parse(localStorage.getItem("ompath:revision-pack:topics:guest") || "[]");
        setCompletedTopics(Array.isArray(saved) ? saved : []);
      } catch { setCompletedTopics([]); }
    }
    return () => { alive = false; };
  }, [user?.id]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(false);
    const academicData = year === "all"
      ? Promise.all([
          getAcademicYears(),
          Promise.all([1, 2, 3, 4, 5, 6].map(getSemestersForYear)).then((rows) => rows.flat()),
          Promise.all([1, 2, 3, 4, 5, 6].map(getUnitsForYear)).then((rows) => rows.flat()),
        ])
      : Promise.all([getAcademicYears(), getSemestersForYear(year), getUnitsForYear(year)]);
    academicData.then(async ([yearRows, semesterRows, unitRows]) => {
        if (!alive) return;
        setYears(yearRows);
        setSemesters(semesterRows);
        setUnits(unitRows);
        const normalise = (value: string) => value.toLowerCase().replace(/&/g, "and").replace(/paediatrics/g, "pediatrics").replace(/^year\s*\d\s*:\s*/i, "").replace(/[^a-z0-9]/g, "");
        const requested = normalise(requestedUnit);
        const requestedAlias = year === 4
          ? ({ paediatrics: "pediatricsandchildhealth", surgery: "generalsurgery" } as Record<string, string>)[requested] || requested
          : requested;
        const matchedUnit = requested ? unitRows.find((u) => [u.name, u.short_name, u.legacy_category].filter(Boolean).some((value) => normalise(String(value)) === requestedAlias)) : undefined;
        // Deep links resolve only through an exact published syllabus title or
        // an approved alias. Broad category similarity is never authoritative.
        const resolvedTopic = deepLinkTopic ? await resolveRevisionTopic(deepLinkTopic) : null;
        if (!alive) return;
        const resolvedUnit = resolvedTopic?.unitId ? unitRows.find((u) => u.id === resolvedTopic.unitId) : undefined;
        setResolvedTopicId(resolvedTopic?.topicId || null);
        if (resolvedTopic?.canonicalTerm && resolvedTopic.matchType !== "syllabus_title") setQuery(resolvedTopic.canonicalTerm);
        const hasTopicDeepLink = Boolean(deepLinkTopic || requestedUnit);
        setSelectedUnit((current) => current && unitRows.some((u) => u.id === current.id)
          ? unitRows.find((u) => u.id === current.id) || null
          : resolvedUnit || matchedUnit || (!hasTopicDeepLink ? unitRows[0] || null : null));
        setLoading(false);
      })
      .catch(() => { if (alive) { setLoadError(true); setLoading(false); } });
    return () => { alive = false; };
  }, [year, requestedUnit, deepLinkTopic]);

  useEffect(() => {
    if (!selectedUnit) { setTopics([]); setResources([]); return; }
    let alive = true;
    setUnitLoading(true);
    Promise.all([getTopicsForUnit(selectedUnit.id), getUnitResources(selectedUnit)])
      .then(([topicRows, resourceRows]) => {
        if (!alive) return;
        setTopics(topicRows);
        setResources(resourceRows);
        setUnitLoading(false);
      })
      .catch(() => { if (alive) setUnitLoading(false); });
    return () => { alive = false; };
  }, [selectedUnit?.id]);

  const visibleUnits = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchingUnitExists = !q || units.some((u) => [u.name, u.short_name, u.course_code, u.description].filter(Boolean).join(" ").toLowerCase().includes(q));
    return units.filter((u) => {
      const semesterMatch = semester === "all" || semesters.find((s) => s.id === u.semester_id)?.semester_number === semester;
      const textMatch = !q || !matchingUnitExists || [u.name, u.short_name, u.course_code, u.description].filter(Boolean).join(" ").toLowerCase().includes(q);
      return semesterMatch && textMatch;
    });
  }, [units, semester, semesters, query]);

  const filteredTopics = useMemo(() => topics.filter((t) => topicMatches(t, query.trim())), [topics, query]);
  const completeCount = topics.filter((t) => completedTopics.includes(t.id)).length;
  const progress = topics.length ? Math.round((completeCount / topics.length) * 100) : 0;
  const freePreviewResources = resources.filter((r) => r.kind === "article" || r.kind === "mcq").slice(0, 2);
  const [more, setMore] = useState<Set<string>>(new Set());
  const listed = access.unlocked && !access.loading ? resources : freePreviewResources;
  const canUsePremium = !access.loading && access.unlocked;

  const toggleTopic = (id: string) => {
    const wasCompleted = completedTopics.includes(id);
    const next = wasCompleted ? completedTopics.filter((x) => x !== id) : [...completedTopics, id];
    setCompletedTopics(next);
    if (user?.id) {
      void setTopicProgress(user.id, id, {
        status: wasCompleted ? "not_started" : "completed",
        completed_at: wasCompleted ? null : new Date().toISOString(),
      }).catch(() => { /* the checklist remains usable if progress sync is temporarily unavailable */ });
      return;
    }
    try {
      localStorage.setItem("ompath:revision-pack:topics:guest", JSON.stringify(next));
    } catch { /* guest progress is optional; never block learning */ }
  };

  const chooseTopic = (topic: SyllabusTopic) => {
    setQuery(topic.title);
    setResolvedTopicId(topic.id);
    const el = document.getElementById(`revision-topic-${topic.id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  // Match the topic to actual published notes in this unit. The overview receives
  // the IDs and fetches full note text; it never treats resource titles as evidence.
  const showTopicOverview = Boolean(deepLinkTopic || resolvedTopicId) && Boolean(query.trim());

  useEffect(() => {
    if (!showTopicOverview || query.trim().length < 3) { setTopicSearchNotes([]); return; }
    let alive = true;
    void searchPublishedArticles(query).then((rows) => {
      if (!alive) return;
      const unitCategory = (selectedUnit?.legacy_category || "").toLowerCase();
      const matches = rows.filter((row) => row.category !== "Stories")
        .sort((a, b) => Number(b.category?.toLowerCase() === unitCategory) - Number(a.category?.toLowerCase() === unitCategory));
      setTopicSearchNotes(matches.slice(0, 6).map((row) => ({ id: row.id, title: row.title })));
    }).catch(() => { if (alive) setTopicSearchNotes([]); });
    return () => { alive = false; };
  }, [query, selectedUnit?.legacy_category, showTopicOverview]);

  const topicNoteResources = useMemo(() => {
    const terms = query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
    if (!terms.length) return [];
    return resources.filter((r) => r.kind === "article").map((r) => {
      const title = r.title.toLowerCase();
      const score = terms.reduce((n, term) => n + (title.includes(term) ? (term.length > 5 ? 2 : 1) : 0), 0);
      return { resource: r, score };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.resource.title.localeCompare(b.resource.title)).slice(0, 5).map((x) => ({ id: x.resource.id, title: x.resource.title }));
  }, [resources, query]);

  const topicNoteRefs = useMemo(() => {
    const seen = new Set<string>();
    return [...topicSearchNotes, ...topicNoteResources].filter((r) => r.id && !seen.has(r.id) && seen.add(r.id)).slice(0, 6);
  }, [topicSearchNotes, topicNoteResources]);

  const yearOf = (u: Unit) => years.find((y) => y.id === u.academic_year_id)?.year_number ?? year;
  return (
    <main>
      <Helmet>
        <title>Revision Pack | OmpathStudy</title>
        <meta name="description" content="Pick a unit, tick off its topics, and open its notes, MCQs and past papers in one place." />
        <meta name="robots" content="noindex" />
      </Helmet>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Revision pack" }]} title="Revision pack"
        lead="Pick a unit, tick off its topics as you revise, and open its notes, MCQs and papers from one page."
        search={{ value: query, onChange: setQuery, placeholder: "Search a unit or topic" }}
        tabs={[{ value: null, label: "All years" }, ...(years.length ? years.map((y) => y.year_number) : [1, 2, 3, 4, 5, 6]).map((y) => ({ value: y, label: `Year ${y}` }))]} tab={year === "all" ? null : year} onTab={(y) => { setYear(y ?? "all"); setSemester("all"); }}
        aside={<div className="flex flex-wrap gap-2"><Link to="/revision-planner" className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:border-white hover:bg-white/10">Study planner</Link><Link to="/my-revision" className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:border-white hover:bg-white/10">My revision</Link></div>}
      />
      <div className="mx-auto max-w-6xl space-y-12 px-5 py-6 sm:py-8">
        <div className="grid gap-3 sm:grid-cols-[1fr_16rem]">
          <select aria-label="Unit" value={selectedUnit?.id ?? ""} onChange={(e) => setSelectedUnit(units.find((u) => u.id === e.target.value) ?? null)} className={field} disabled={loading}>
            <option value="" disabled>{loading ? "Loading units" : "Choose a unit"}</option>
            {(selectedUnit && !visibleUnits.some((u) => u.id === selectedUnit.id) ? [selectedUnit, ...visibleUnits] : visibleUnits).map((u) => <option key={u.id} value={u.id}>{u.name}{year === "all" ? `, Year ${yearOf(u)}` : ""}</option>)}
          </select>
          <select aria-label="Semester" value={semester} onChange={(e) => setSemester(e.target.value === "all" ? "all" : Number(e.target.value))} className={field}>
            <option value="all">All semesters</option>
            {[...new Map(semesters.map((s) => [s.semester_number, s])).values()].map((s) => <option key={s.id} value={s.semester_number}>{year === "all" ? `Semester ${s.semester_number}` : s.title || `Semester ${s.semester_number}`}</option>)}
          </select>
        </div>

        {loadError && <p role="alert">The units could not be loaded. <button type="button" onClick={() => window.location.reload()} className="font-bold text-primary underline">Try again</button></p>}
        {!selectedUnit && !loading && !loadError && <p className="py-6 text-center text-muted-foreground">{deepLinkTopic ? `“${deepLinkTopic}” is not linked to a unit yet. Choose its unit above.` : "Choose a unit above to begin."}</p>}

        {selectedUnit && <>
          <section>
            <h2 className={H2}>{selectedUnit.name}</h2>
            <p className="mt-1 max-w-3xl text-muted-foreground">{[`Year ${yearOf(selectedUnit)}`, selectedUnit.course_code].filter(Boolean).join(", ")}{topics.length > 0 && `. ${completeCount} of ${topics.length} topics revised`}. <Link to={`/year/${yearOf(selectedUnit)}/unit/${selectedUnit.slug}`} className="font-semibold text-primary hover:underline">Open the unit page</Link></p>
            {topics.length > 0 && <div className="mt-3 h-1.5 max-w-3xl overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Topics revised" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} /></div>}
          </section>

          {showTopicOverview && (
            <section>
              <h2 className={H2}>{query}, from the beginning</h2>
              <div className="mt-3"><AiTopicOverview topic={query} unit={selectedUnit.name} noteTitles={topicNoteRefs.map((r) => r.title)} noteIds={topicNoteRefs.map((r) => r.id)} /></div>
            </section>
          )}

          {(unitLoading || filteredTopics.length > 0) && (
            <section>
              <h2 className={H2}>Topics</h2>
              {unitLoading ? <div className={`mt-1 ${rowGrid}`} aria-busy="true">{Array.from({ length: 6 }, (_, i) => <span key={i} className="block border-b border-border py-4"><span className="block h-4 animate-pulse rounded bg-muted" /></span>)}</div> : (
                <ul className={`mt-1 ${rowGrid}`}>
                  {filteredTopics.map((topic) => {
                    const done = completedTopics.includes(topic.id);
                    return <li id={`revision-topic-${topic.id}`} key={topic.id} className={`flex items-start gap-3 border-b border-border py-3.5 ${resolvedTopicId === topic.id ? "bg-primary/5" : ""}`}>
                      <button type="button" onClick={() => toggleTopic(topic.id)} aria-label={`${topic.title}: ${done ? "revised" : "mark as revised"}`} aria-pressed={done} className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${done ? "border-primary bg-primary text-primary-foreground" : "border-input hover:border-primary"}`}>{done && <Check className="h-4 w-4" aria-hidden />}</button>
                      <button type="button" onClick={() => chooseTopic(topic)} className="min-w-0 flex-1 text-left hover:text-primary"><span className="block text-[15px] font-semibold leading-snug">{topic.title}</span>{topic.description && <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">{topic.description}</span>}</button>
                    </li>;
                  })}
                </ul>
              )}
            </section>
          )}

          {GROUPS.map((g) => {
            const list = listed.filter((r) => (r.kind as string) === g.kind), some = more.has(g.kind) ? list : list.slice(0, 10);
            return list.length > 0 && (
              <section key={g.kind}>
                <h2 className={H2}>{g.label} <span className="font-sans text-base font-normal text-muted-foreground">{resources.filter((r) => (r.kind as string) === g.kind).length}</span></h2>
                <ul className={`mt-1 ${rowGrid}`}>{some.map((r) => <li key={`${r.kind}:${r.id}`} className="min-w-0"><PictureRow to={resourcePath(r)} title={shortTitle(r.title, "")} /></li>)}</ul>
                <MoreButton left={list.length - some.length} onClick={() => setMore((m) => new Set(m).add(g.kind))} />
              </section>
            );
          })}
          {!unitLoading && !resources.length && <p className="text-muted-foreground">Nothing has been added to this unit yet.</p>}
        </>}

        {!access.loading && !access.unlocked && (
          <section>
            <h2 className={H2}>Open the whole pack</h2>
            <p className="mt-1 max-w-3xl text-muted-foreground">{resources.length > freePreviewResources.length ? `${resources.length - freePreviewResources.length} more notes, question banks and papers for this unit come with a subscription.` : "A subscription opens every unit's revision pack."}</p>
            <div className="mt-5 max-w-3xl"><Paywall settings={access.settings} label="revision resources" headline="Unlock your complete Revision Pack" blurb="Every unit's topics, notes, question banks and papers in one place." onUnlocked={access.applyPass} /></div>
          </section>
        )}
      </div>
    </main>
  );
}
