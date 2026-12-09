import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import {
  ArrowRight, BookOpen, Brain, CalendarDays, CheckCircle2, ClipboardList,
  FileText, FolderOpen, GraduationCap, LibraryBig, ListChecks, Loader2,
  Search, Stethoscope,
} from "lucide-react";
import {
  classifyContentType, getUnitResources, getUnitsForYear, getUnitsForYearSemester,
  resourcePath, type Unit, type UnitResource,
} from "@/lib/academic";
import { COURSE_OUTLINES } from "@/data/courseOutlines";
import { SITE_URL } from "@/lib/seo";

type SubjectKey = "imed" | "psychiatry";
type Bundle = { unit: Unit; resources: UnitResource[] };
type CuratedPaper = { title: string; href: string; detail: string };

const CURATED_PAPERS: Record<SubjectKey, CuratedPaper[]> = {
  imed: [
    { title: "Internal Medicine 4th Year First-Semester CAT: GI and hepatology", href: "/notes/papers-internal-medicine-cat-4th-year-first-semester-gi-hepatology", detail: "First-semester CAT · Gastroenterology and hepatology" },
    { title: "Internal Medicine End-of-Semester CAT: haematology and renal", href: "/notes/papers-internal-medicine-haematology-and-renal-cat", detail: "30 MCQs and 3 short-answer questions" },
    { title: "Internal Medicine Rheumatology CAT", href: "/notes/papers-internal-medicine-rheumatology-cat", detail: "30 MCQs and 5 short-answer questions" },
    { title: "Junior Clerkship in Internal Medicine main exam — 31 January 2024", href: "/notes/papers-internal-medicine-main-exam-paper-one-31-january-2024", detail: "70 MCQs and 8 short-answer questions" },
    { title: "Internal Medicine main exam — 3 July 2019", href: "/notes/papers-internal-medicine-main-exam-paper-one-3-july-2019", detail: "100 MCQs, 5 SAQs and 3 essays" },
    { title: "Internal Medicine supplementary exam — 14 August 2019", href: "/notes/papers-internal-medicine-supplementary-exam-paper-two-14-august-2019", detail: "Supplementary Paper Two" },
  ],
  psychiatry: [
    { title: "Year 4 Psychiatry CAT — June 2023", href: "/notes/papers-psychiatry-year-4-cat-june-2023-schizophrenia-mood-and-pharmacology", detail: "29 of 30 MCQs available · schizophrenia, mood, cognition and psychopharmacology" },
    { title: "Year 6 Psychiatry CAT — June 2023", href: "/notes/papers-psychiatry-year-6-cat-june-2023-psychopathology-and-psychotic-disorders", detail: "30 MCQs · psychopathology, psychosis, mood and child psychiatry" },
    { title: "Year 6 Psychiatry CAT — October 2023", href: "/notes/papers-psychiatry-year-6-cat-october-2023-violence-defences-and-sleep", detail: "20 MCQs · violence, defence mechanisms, hallucinations and sleep" },
  ],
};

const SUBJECTS: Record<SubjectKey, { title: string; code: string; subtitle: string; library: string; outline: string; sections: string[] }> = {
  imed: {
    title: "Internal Medicine",
    code: "MBIM 4111 · Junior Clerkship in Internal Medicine I",
    subtitle: "First-semester revision: respiratory, cardiovascular, gastroenterology and haematology, following the Year 4 course outline.",
    library: "/library/year-4/internal-medicine",
    outline: "/course-outlines/internal-medicine",
    sections: ["im-t1-resp", "im-t1-cvs", "im-t1-git", "im-t1-haem"],
  },
  psychiatry: {
    title: "Psychiatry & Mental Health",
    code: "MBPS 4511 · Junior Clerkship in Mental Health I",
    subtitle: "Semester 1 foundations: psychiatric assessment, psychopathology, major disorders, emergencies and the first CAT/OSCE.",
    library: "/library/year-4/psychiatry",
    outline: "/course-outlines/psychiatry",
    sections: ["psy-s1", "psy-s1-rot"],
  },
};

function ResourceList({ rows }: { rows: UnitResource[] }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? rows.filter((r) => `${r.title} ${r.content_type || ""} ${r.exam_type || ""} ${r.exam_year || ""}`.toLowerCase().includes(q)) : rows;
  }, [rows, query]);
  const groups = useMemo(() => {
    const map = new Map<string, UnitResource[]>();
    for (const r of filtered) {
      const type = classifyContentType(r);
      if (!map.has(type)) map.set(type, []);
      map.get(type)!.push(r);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered]);

  if (!rows.length) return <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">No linked digital resources were returned for this unit yet. Use the course library and past-paper links below; they remain available.</p>;

  return (
    <div className="mt-4">
      <label className="relative block max-w-lg">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search this subject's notes, CATs, MCQs or cards" className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary" />
      </label>
      <p className="mt-2 text-xs text-muted-foreground">{filtered.length} resource{filtered.length === 1 ? "" : "s"} shown · includes published notes, MCQ sets, flashcards and examination resources.</p>
      {groups.length ? groups.map(([type, items]) => (
        <section key={type} className="mt-5">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-foreground"><FileText className="h-4 w-4 text-primary" />{type} <span className="text-xs font-medium text-muted-foreground">({items.length})</span></h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {items.map((r) => (
              <li key={`${r.kind}:${r.id}`}>
                <Link to={resourcePath(r)} className="group flex h-full items-start gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/50">
                  <span className="mt-0.5 rounded-lg bg-primary/10 p-2 text-primary"><BookOpen className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-snug text-foreground group-hover:text-primary">{r.title}</span>
                    <span className="mt-1 block text-[11px] text-muted-foreground">{[r.exam_type, r.exam_year, r.content_type].filter(Boolean).join(" · ") || type}</span>
                  </span>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )) : <p className="mt-4 text-sm text-muted-foreground">No resources match that search.</p>}
    </div>
  );
}

function PaperLinks({ subject }: { subject: SubjectKey }) {
  const papers = CURATED_PAPERS[subject];
  return (
    <ul className="mt-3 space-y-2">
      {papers.map((paper) => (
        <li key={paper.href}>
          <Link to={paper.href} className="group flex items-start gap-3 rounded-xl border border-border bg-card p-3 hover:border-primary/50">
            <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold leading-snug group-hover:text-primary">{paper.title}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{paper.detail}</span>
            </span>
            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Syllabus({ subject }: { subject: SubjectKey }) {
  const config = SUBJECTS[subject];
  const outline = COURSE_OUTLINES.find((item) => item.id === (subject === "imed" ? "internal-medicine" : "psychiatry"));
  const sections = (outline?.sections || []).filter((section) => config.sections.includes(section.id));
  return (
    <div className="mt-4 space-y-3">
      {sections.map((section) => (
        <details key={section.id} className="group rounded-xl border border-border bg-card">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">
              <span className="block text-sm font-bold text-foreground">{section.title}</span>
              {section.note && <span className="mt-0.5 block text-xs text-muted-foreground">{section.note}</span>}
            </span>
            <span className="shrink-0 text-xs font-semibold text-primary">{section.items.length} topics</span>
          </summary>
          <ul className="grid gap-1 border-t border-border px-4 py-3 sm:grid-cols-2">
            {section.items.map((item) => (
              <li key={item.id} className="flex items-start gap-2 py-1 text-sm text-foreground/90">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/70" />
                <span>{item.title}{item.week ? <span className="ml-1 text-[11px] text-muted-foreground">· {item.week}</span> : null}</span>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

export default function SemesterOneExamHub() {
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(false);
    (async () => {
      try {
        const [semesterUnits, allUnits] = await Promise.all([
          getUnitsForYearSemester(4, 1).catch(() => []),
          getUnitsForYear(4),
        ]);
        const relevant = (semesterUnits.length ? semesterUnits : allUnits).filter((unit) =>
          /internal medicine|medicine|psychiatry|mental health/i.test(`${unit.name} ${unit.course_code || ""}`)
        );
        const loaded = await Promise.all(relevant.map(async (unit) => ({
          unit,
          resources: await getUnitResources(unit),
        })));
        if (alive) setBundles(loaded);
      } catch {
        if (alive) setLoadError(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const resourcesFor = (subject: SubjectKey) => {
    const matcher = subject === "imed" ? /internal medicine|\bmedicine\b/i : /psychiatry|mental health/i;
    const rows = bundles.filter((b) => matcher.test(`${b.unit.name} ${b.unit.course_code || ""}`)).flatMap((b) => b.resources);
    const seen = new Set<string>();
    return rows.filter((r) => {
      const key = `${r.kind}:${r.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).sort((a, b) => new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime());
  };

  const imedResources = resourcesFor("imed");
  const psychiatryResources = resourcesFor("psychiatry");

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
      <Helmet>
        <title>Year 4 First Semester IMED & Psychiatry Exam Hub | OmpathStudy</title>
        <meta name="description" content="One revision hub for Year 4 first-semester Internal Medicine and Psychiatry: MKU past papers, CATs, MCQs, flashcards, lecture notes, course outlines and library files." />
        <meta name="keywords" content="MKU Year 4 IMED first semester past papers, Internal Medicine CAT, Psychiatry CAT, MBIM 4111, MBPS 4511, Year 4 MCQs, Psychiatry notes Kenya" />
        <link rel="canonical" href={`${SITE_URL}/year-4/semester-one-exam-hub`} />
      </Helmet>

      <nav aria-label="Breadcrumb" className="mb-4 text-xs text-muted-foreground">
        <Link to="/" className="hover:text-primary">Home</Link> › <Link to="/year/4" className="hover:text-primary">Year 4</Link> › <span className="text-foreground">First-semester exam hub</span>
      </nav>

      <header className="overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/10 via-card to-card p-5 sm:p-8">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary"><CalendarDays className="h-4 w-4" /> MKU · Year 4 · Semester 1</p>
        <h1 className="mt-2 max-w-3xl font-serif text-3xl font-bold leading-tight text-foreground sm:text-4xl">First Semester Exam Hub: Internal Medicine & Psychiatry</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">A single place for the first-semester IMED and Psychiatry resources already published on OmpathStudy: examination papers, CATs, MCQs, flashcards, lecture notes, course outlines and the original course-work library.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-border bg-background/80 p-4">
            <p className="flex items-center gap-2 text-sm font-bold"><Stethoscope className="h-4 w-4 text-primary" /> MBIM 4111 · Internal Medicine I</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Respiratory · Cardiovascular · Gastroenterology · Haematology</p>
          </div>
          <div className="rounded-2xl border border-border bg-background/80 p-4">
            <p className="flex items-center gap-2 text-sm font-bold"><Brain className="h-4 w-4 text-primary" /> MBPS 4511 · Psychiatry I</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Assessment · Psychopathology · Major disorders · Emergencies · CAT/OSCE</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/papers?year=4" className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground"><FileText className="h-4 w-4" /> Year 4 past-paper archive</Link>
          <Link to="/imed" className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2.5 text-sm font-bold"><ListChecks className="h-4 w-4" /> IMED topic tracker</Link>
          <Link to="/course-outlines/psychiatry" className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2.5 text-sm font-bold">Psychiatry course outline</Link>
        </div>
      </header>

      {(loading || loadError) && (
        <div className="mt-5 flex items-center gap-2 rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground" role="status">
          {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Loading the live resource lists from the Year 4 units…</> : "The live unit catalogue could not be loaded. The curated past papers, syllabus and course libraries below are still available."}
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {(["imed", "psychiatry"] as SubjectKey[]).map((subject) => {
          const config = SUBJECTS[subject];
          const rows = subject === "imed" ? imedResources : psychiatryResources;
          return (
            <section key={subject} className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-primary">{config.code}</p>
                  <h2 className="mt-1 font-serif text-2xl font-bold text-foreground">{config.title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{config.subtitle}</p>
                </div>
                {subject === "imed" ? <Stethoscope className="h-6 w-6 shrink-0 text-primary" /> : <Brain className="h-6 w-6 shrink-0 text-primary" />}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <Link to={config.library} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-xs font-bold hover:border-primary/50 hover:text-primary"><LibraryBig className="h-3.5 w-3.5" /> Open course library</Link>
                <Link to={config.outline} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-xs font-bold hover:border-primary/50 hover:text-primary"><FolderOpen className="h-3.5 w-3.5" /> Course outline</Link>
                <Link to={`/blog?year=Year%204&unit=${encodeURIComponent(subject === "imed" ? "Year 4: Internal Medicine" : "Year 4: Psychiatry")}`} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-xs font-bold hover:border-primary/50 hover:text-primary"><BookOpen className="h-3.5 w-3.5" /> All notes</Link>
                {subject === "psychiatry" && <Link to="/notes/psychiatry-mcq-revision-bank" className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/5 px-3 py-2 text-xs font-bold text-primary hover:bg-primary/10"><ClipboardList className="h-3.5 w-3.5" /> Psychiatry MCQ bank · 7 topics</Link>}
              </div>

              <div className="mt-6 border-t border-border pt-4">
                <h3 className="flex items-center gap-2 font-serif text-lg font-bold"><ClipboardList className="h-4 w-4 text-primary" /> Past papers & CATs</h3>
                <PaperLinks subject={subject} />
              </div>

              <div className="mt-6 border-t border-border pt-4">
                <h3 className="flex items-center gap-2 font-serif text-lg font-bold"><GraduationCap className="h-4 w-4 text-primary" /> All published notes, MCQs, flashcards & practice</h3>
                {loading ? <p className="mt-3 text-sm text-muted-foreground">Loading…</p> : <ResourceList rows={rows} />}
              </div>

              <div className="mt-6 border-t border-border pt-4">
                <h3 className="font-serif text-lg font-bold">Semester syllabus checklist</h3>
                <Syllabus subject={subject} />
              </div>
            </section>
          );
        })}
      </div>

      <section className="mt-8 rounded-2xl border border-border bg-muted/30 p-5">
        <h2 className="font-serif text-xl font-bold">More Year 4 exam resources</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["/mcqs?year=Year%204", "Year 4 MCQ library", "Question banks and explanations."],
            ["/flashcards?year=Year%204", "Year 4 flashcards", "Active recall across published decks."],
            ["/exams?year=Year%204", "Timed exam centre", "Timed practice and exam-style questions."],
            ["/papers?year=4", "All Year 4 past papers", "Browse every paper currently catalogued for Year 4."],
            ["/library/year-4", "Complete Year 4 course library", "All departments, books, slides and handouts."],
            ["/year/4", "Year 4 study hub", "All Year 4 units and learning resources."],
          ].map(([href, title, detail]) => (
            <Link key={href} to={href} className="rounded-xl border border-border bg-card p-3 hover:border-primary/50">
              <span className="block text-sm font-bold">{title}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{detail}</span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
