import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import {
  ArrowRight, BookMarked, CalendarDays, CheckCircle2, FileText,
  GraduationCap, Library, ListChecks, LockKeyhole, Search, ShieldCheck, Target,
} from "lucide-react";
import { useAccess } from "@/lib/access";
import { useAuth } from "@/hooks/useAuth";
import {
  getAcademicYears, getSemestersForYear, getTopicsForUnit, getUnitsForYear,
  getUnitResources, resolveRevisionTopic, resourcePath, type AcademicYear, type Semester, type SyllabusTopic,
  type Unit, type UnitResource,
} from "@/lib/academic";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Paywall } from "@/components/Paywall";
import { getTopicProgress, setTopicProgress } from "@/lib/study";
import { Skeleton } from "@/components/ui/skeleton";
import AiTopicOverview from "@/components/AiTopicOverview";
import { searchPublishedArticles } from "@/lib/store";

const TYPE_LABEL: Record<UnitResource["kind"], string> = {
  article: "Notes & articles",
  mcq: "MCQ banks",
  flashcard: "Flashcards",
  essay: "SAQ practice",
  exam: "Examinations",
  story: "Clinical stories",
};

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
  const resourceCounts = useMemo(() => resources.reduce<Record<string, number>>((acc, item) => {
    acc[item.kind] = (acc[item.kind] || 0) + 1;
    return acc;
  }, {}), [resources]);
  const completeCount = topics.filter((t) => completedTopics.includes(t.id)).length;
  const progress = topics.length ? Math.round((completeCount / topics.length) * 100) : 0;
  const freePreviewResources = resources.filter((r) => r.kind === "article" || r.kind === "mcq").slice(0, 2);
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

  return (
    <main className="mx-auto w-full max-w-7xl px-3 py-6 sm:px-5 sm:py-10">
      <Helmet>
        <title>Revision Pack | OmpathStudy</title>
        <meta name="description" content="A structured medical revision workspace connecting your curriculum, topics, learning resources and examination preparation." />
        <meta name="robots" content="noindex" />
      </Helmet>

      <header className="overflow-hidden rounded-3xl border border-border bg-card">
        <div className="relative p-5 sm:p-8">
          <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-primary/10 blur-3xl" />
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
                <BookMarked className="h-4 w-4" /> OmpathStudy premium learning
                <Badge variant="secondary">Revision Pack</Badge>
              </div>
              <h1 className="mt-3 font-serif text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Revise with a plan, not guesswork.</h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
                Explore your curriculum, find the topics for each unit, and bring together published notes, question banks and learning resources in one revision workspace.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline"><Link to="/revision-planner"><CalendarDays className="mr-2 h-4 w-4" /> Study planner</Link></Button>
              <Button asChild variant="outline"><Link to="/my-revision"><Target className="mr-2 h-4 w-4" /> My revision</Link></Button>
            </div>
          </div>
          <div className="relative mt-7 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-background/85 p-4">
              <GraduationCap className="h-5 w-5 text-primary" />
              <p className="mt-2 text-lg font-bold">{years.length || "—"} academic years</p>
              <p className="text-xs text-muted-foreground">Browse the published curriculum</p>
            </div>
            <div className="rounded-2xl border border-border bg-background/85 p-4">
              <Library className="h-5 w-5 text-primary" />
              <p className="mt-2 text-lg font-bold">{units.length || "—"} units</p>
              <p className="text-xs text-muted-foreground">Units available in the selected year</p>
            </div>
            <div className="rounded-2xl border border-border bg-background/85 p-4">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              <p className="mt-2 text-lg font-bold">{progress}% topic progress</p>
              <p className="text-xs text-muted-foreground">Your checklist for the selected unit</p>
            </div>
          </div>
        </div>
      </header>

      <section className="mt-6 grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="h-fit rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary" />
            <h2 className="font-semibold">Curriculum explorer</h2>
          </div>
          <label htmlFor="rp-academic-year" className="mt-5 block text-xs font-semibold text-muted-foreground">Academic year</label>
          <select id="rp-academic-year" value={year} onChange={(e) => { setYear(e.target.value === "all" ? "all" : Number(e.target.value)); setSemester("all"); }}
            className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm">
            <option value="all">All years</option>{(years.length ? years.map((y) => y.year_number) : [1, 2, 3, 4, 5, 6]).map((y) => <option key={y} value={y}>Year {y}</option>)}
          </select>
          <label htmlFor="rp-semester" className="mt-4 block text-xs font-semibold text-muted-foreground">Semester</label>
          <select id="rp-semester" value={semester} onChange={(e) => setSemester(e.target.value === "all" ? "all" : Number(e.target.value))}
            className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm">
            <option value="all">All semesters</option>
            {semesters.map((s) => <option key={s.id} value={s.semester_number}>{s.title || `Semester ${s.semester_number}`}</option>)}
          </select>
          <div className="relative mt-4">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search units or topics…" className="pl-9" />
          </div>
          <div className="mt-4 flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Units</p>
            <span className="text-xs text-muted-foreground">{visibleUnits.length}</span>
          </div>
          <div className="mt-2 max-h-[55vh] space-y-1 overflow-y-auto pr-1">
            {loading ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />) :
              visibleUnits.map((unit) => (
                <button key={unit.id} type="button" onClick={() => setSelectedUnit(unit)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${selectedUnit?.id === unit.id ? "border-primary/50 bg-primary/5" : "border-transparent hover:border-border hover:bg-muted/60"}`}>
                  <span className="block text-sm font-semibold text-foreground">{unit.name}</span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">{unit.course_code || `Year ${years.find((y) => y.id === unit.academic_year_id)?.year_number ?? year} unit`}</span>
                </button>
              ))}
            {!loading && !visibleUnits.length && <p className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">No units match this search and semester.</p>}
          </div>
        </aside>

        <div className="min-w-0 space-y-5">
          {loadError && <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">The curriculum could not be loaded. Please refresh and try again.</div>}
          {selectedUnit ? (
            <>
              <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-primary">{selectedUnit.course_code || `Year ${years.find((y) => y.id === selectedUnit.academic_year_id)?.year_number ?? year} · Academic unit`}</p>
                    <h2 className="mt-1 font-serif text-2xl font-bold">{selectedUnit.name}</h2>
                    {selectedUnit.description && <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{selectedUnit.description}</p>}
                  </div>
                  <Badge variant={canUsePremium ? "default" : "secondary"}>{canUsePremium ? "Learning workspace" : "Preview"}</Badge>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-muted/60 p-3"><p className="text-xl font-bold">{topics.length}</p><p className="text-xs text-muted-foreground">Syllabus topics</p></div>
                  <div className="rounded-xl bg-muted/60 p-3"><p className="text-xl font-bold">{resources.length}</p><p className="text-xs text-muted-foreground">Published resources</p></div>
                  <div className="rounded-xl bg-muted/60 p-3"><p className="text-xl font-bold">{progress}%</p><p className="text-xs text-muted-foreground">Topic checklist progress</p></div>
                </div>
                {selectedUnit.learning_objectives && (
                  <div className="mt-5 rounded-xl border border-border p-4">
                    <h3 className="text-sm font-semibold">Unit learning objectives</h3>
                    <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">{selectedUnit.learning_objectives}</p>
                  </div>
                )}
              </section>

              {showTopicOverview && (
                <section className="rounded-2xl border border-primary/25 bg-card p-5 sm:p-6">
                  <div className="mb-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-primary">Start here · {selectedUnit.name}</p>
                    <h3 className="mt-1 font-serif text-2xl font-bold">Understand {query} from the beginning</h3>
                    <p className="mt-1 text-sm text-muted-foreground">First understand what the topic is, then the normal process, the mechanism and the clinical relevance. Select an answer in the short check to reveal the explanation.</p>
                  </div>
                  <AiTopicOverview topic={query} unit={selectedUnit.name} noteTitles={topicNoteRefs.map((r) => r.title)} noteIds={topicNoteRefs.map((r) => r.id)} />
                </section>
              )}

              <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h3 className="font-serif text-xl font-bold">Topic directory</h3><p className="mt-1 text-xs text-muted-foreground">Use this as your unit-by-unit revision checklist.</p></div>
                  <div className="w-32"><Progress value={progress} /><p className="mt-1 text-right text-[10px] text-muted-foreground">{completeCount}/{topics.length} marked revised</p></div>
                </div>
                {unitLoading ? <div className="mt-4 space-y-2"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div> :
                  filteredTopics.length ? <div className="mt-4 divide-y divide-border">
                    {filteredTopics.map((topic) => {
                      const done = completedTopics.includes(topic.id);
                      return <div id={`revision-topic-${topic.id}`} key={topic.id} className={`flex items-start gap-3 py-3 ${resolvedTopicId === topic.id ? "rounded-lg bg-primary/5 px-2 ring-1 ring-primary/30" : ""}`}>
                        <button type="button" onClick={() => toggleTopic(topic.id)} aria-label={done ? "Mark topic not revised" : "Mark topic revised"} aria-pressed={done}
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${done ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
                          {done && <CheckCircle2 className="h-4 w-4" />}
                        </button>
                        <button type="button" onClick={() => chooseTopic(topic)} className="min-w-0 flex-1 text-left">
                          <span className={`block text-sm font-semibold ${done ? "text-muted-foreground line-through" : "text-foreground"}`}>{topic.title}</span>
                          {topic.description && <span className="mt-1 block line-clamp-2 text-xs leading-5 text-muted-foreground">{topic.description}</span>}
                          {topic.learning_objectives && <span className="mt-1 block text-[11px] text-muted-foreground">Learning objectives available</span>}
                        </button>
                        {topic.importance && <Badge variant="outline" className="shrink-0 text-[10px]">{topic.importance}</Badge>}
                      </div>;
                    })}
                  </div> : <p className="mt-4 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No syllabus topics have been mapped to this unit yet. Published resources are listed below.</p>}
              </section>

              <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <div><h3 className="font-serif text-xl font-bold">Learning resources</h3><p className="mt-1 text-xs text-muted-foreground">Existing published OmpathStudy material, grouped by resource type.</p></div>
                  <Library className="h-5 w-5 text-primary" />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {Object.entries(resourceCounts).map(([kind, count]) => <Badge key={kind} variant="secondary">{TYPE_LABEL[kind as UnitResource["kind"]] || kind}: {count}</Badge>)}
                </div>
                {resources.length ? <div className="mt-4 space-y-2">
                  {(canUsePremium ? resources : freePreviewResources).map((resource) => (
                    <Link key={`${resource.kind}:${resource.id}`} to={resourcePath(resource)}
                      className="flex items-center gap-3 rounded-xl border border-border p-3 transition hover:border-primary/40 hover:bg-muted/30">
                      {resource.kind === "mcq" ? <ListChecks className="h-4 w-4 shrink-0 text-primary" /> : resource.kind === "flashcard" ? <GraduationCap className="h-4 w-4 shrink-0 text-primary" /> : <FileText className="h-4 w-4 shrink-0 text-primary" />}
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{resource.title}</span><span className="text-xs text-muted-foreground">{TYPE_LABEL[resource.kind] || "Learning resource"}</span></span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  ))}
                  {!canUsePremium && resources.length > freePreviewResources.length && <div className="rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4"><p className="text-sm font-semibold">More resources in this unit</p><p className="mt-1 text-xs text-muted-foreground">{resources.length - freePreviewResources.length} additional published resources are included in the complete revision workspace.</p></div>}
                </div> : <p className="mt-4 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No published resources are currently linked to this unit.</p>}
              </section>

              <section className="rounded-2xl border border-border bg-muted/30 p-5 sm:p-6">
                <div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><div><h3 className="font-semibold">Academic references and lecturer materials</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">The unit directory currently uses the published syllabus and linked OmpathStudy resources. Textbook chapter locators, lecturer handouts and guideline citations will only be displayed when verified source mappings are available; references are never fabricated.</p></div></div>
              </section>
            </>
          ) : <div className="rounded-2xl border border-dashed border-border p-8 text-center sm:p-12">
            {params.get("topic") || params.get("q") ? (
              <>
                <p className="font-semibold text-foreground">Choose the relevant academic unit</p>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">
                  We found your topic search, but it is not yet linked to one verified unit in the curriculum. Select the correct unit from the explorer; OmpathStudy will not guess the academic year or discipline.
                </p>
              </>
            ) : <p className="text-sm text-muted-foreground">Choose an academic unit to explore its revision pack.</p>}
          </div>}
        </div>
      </section>

      {!access.loading && !access.unlocked && (
        <section className="mt-6 rounded-3xl border border-primary/25 bg-card p-5 sm:p-7">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><LockKeyhole className="h-6 w-6" /></div>
            <Badge className="mt-3">Premium feature</Badge>
            <h2 className="mt-3 font-serif text-2xl font-bold">Unlock the complete Revision Pack</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Explore the curriculum and preview selected resources. A subscription unlocks the full revision workspace and its complete linked learning library.</p>
          </div>
          <div className="mx-auto mt-5 max-w-3xl"><Paywall settings={access.settings} label="revision resources" headline="Unlock your complete Revision Pack" blurb="Get the full unit revision workspace, linked learning resources and premium study tools." onUnlocked={access.applyPass} /></div>
        </section>
      )}

      <p className="mt-6 text-center text-[11px] text-muted-foreground">Signed-in topic progress is saved to your OmpathStudy account. Guest progress is saved in this browser. The existing revision planner remains a separate workspace.</p>
    </main>
  );
}
