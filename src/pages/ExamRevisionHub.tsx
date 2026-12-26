import { useEffect, useMemo, useState } from "react";
import { siteRows, siteRpc } from "@/lib/site-data";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, BookOpenCheck, CalendarClock, FileText, ListChecks, Search, Sparkles, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { updateMetaTags } from "@/lib/seo";
import { isPublicMcqSet } from "@/lib/content-policy";
import { canonicalUnit, examUnit, examYear, isWeekly, setPath, shortTitle, type CatalogRow } from "@/lib/examMeta";
import { useMyYear } from "@/hooks/useMyYear";
import { isMku, useUniversity } from "@/lib/university";

/** Sep-Dec is trimester 1, Jan-Apr trimester 2, May-Aug trimester 3: the same calendar the MKU timetable follows. */
export function currentSemester(date = new Date()): 1 | 2 | 3 {
  const month = date.getMonth() + 1;
  return month >= 9 ? 1 : month <= 4 ? 2 : 3;
}

export type CutSlot = "CAT 1" | "CAT 2" | "CAT 3" | "End of semester exam" | "Other past papers" | "Practice and weekly exams";
const SLOTS: CutSlot[] = ["CAT 1", "CAT 2", "CAT 3", "End of semester exam", "Other past papers", "Practice and weekly exams"];

/** Which cut a title belongs to, read from the words in it. Real past papers that name no cut fall under "Other past papers". */
export function cutOf(title: string, category: string, kind: string): CutSlot {
  const text = `${title} ${category}`.toLowerCase();
  const n = /\b(?:cat|cut|midsem|mid[- ]sem(?:ester)?)\s*(?:no\.?\s*)?([1-3])\b/.exec(text)?.[1];
  if (n) return `CAT ${n}` as CutSlot;
  if (/\bcat\b|continuous assessment/.test(text)) return "CAT 1";
  if (/end of (?:the )?(?:\d+(?:st|nd|rd|th) )?sem|end[- ]sem|main exam|final exam|supplementary/.test(text)) return "End of semester exam";
  return kind === "past_paper" ? "Other past papers" : "Practice and weekly exams";
}

export function semesterOf(title: string, category: string): 1 | 2 | 3 | null {
  const m = /(?:sem(?:ester)?|trimester|tri)\s*([1-3])\b/i.exec(`${title} ${category}`);
  return m ? (Number(m[1]) as 1 | 2 | 3) : null;
}

type Item = { id: string; title: string; href: string; slot: CutSlot; unit: string; year: number | null; sem: 1 | 2 | 3 | null; real: boolean; questions: number; examYear: string; university: string | null };

const YEARS = [1, 2, 3, 4, 5, 6];

export default function ExamRevisionHub() {
  const [params, setParams] = useSearchParams();
  const { year: myYear } = useMyYear();
  const [uni] = useUniversity();
  const year = Number(params.get("year")) || myYear || 4;
  const semParam = params.get("sem");
  const autoSem = currentSemester();
  const sem: 0 | 1 | 2 | 3 = semParam === "all" ? 0 : ([1, 2, 3].includes(Number(semParam)) ? (Number(semParam) as 1 | 2 | 3) : autoSem);
  const unitParam = params.get("unit") || "";
  const [q, setQ] = useState("");
  const [allUniversities, setAllUniversities] = useState(!isMku(uni));
  const [rows, setRows] = useState<CatalogRow[] | null>(null);
  const [papers, setPapers] = useState<any[]>([]);
  const [shared, setShared] = useState<any[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    updateMetaTags({
      title: "Exam revision by CAT: past papers, MCQs and essays in one place",
      description: "Revise for your next CAT or end-of-semester exam: every real past paper and practice set for a unit, laid out as CAT 1, CAT 2, CAT 3 and the end exam. Free for medical students.",
    });
  }, []);
  useEffect(() => setAllUniversities(!isMku(uni)), [uni]);

  useEffect(() => {
    let live = true;
    siteRpc<CatalogRow>("exam_catalog").then((d) => (d ? { data: d, error: null } : (supabase as any).rpc("exam_catalog", undefined, { get: true }))).then(({ data, error }: { data: CatalogRow[] | null; error: unknown }) => {
      if (!live) return;
      if (error || !data) { setFailed(true); setRows([]); return; }
      setRows(data.filter(isPublicMcqSet).filter((r) => r.question_count > 0));
    });
    siteRows("full_papers", "id,title,slug,category,academic_year,exam_year,exam_type,mcqs,essay_questions,short_answer_questions,long_answer_questions", "created_at", 600)
      .then((d) => (d ? { data: d, error: null } : (supabase as any).from("full_papers").select("id,title,slug,category,academic_year,exam_year,exam_type,mcqs,essay_questions,short_answer_questions,long_answer_questions").eq("published", true).is("deleted_at", null).order("created_at", { ascending: false }).limit(400)))
      .then(({ data, error }: { data: any[] | null; error: unknown }) => { if (live && !error) setPapers(data || []); });
    fetch("/api/contribute").then((r) => (r.ok ? r.json() : { papers: [] })).then((d) => { if (live) setShared(d.papers || []); }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    const seen = new Set<string>();
    for (const r of rows || []) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      const y = examYear(r.category, r.title);
      out.push({
        id: r.id, title: shortTitle(r.title, r.category), href: r.kind === "bank" ? `/mcqs/${(r.slug || "").trim() || r.id}` : setPath(r),
        slot: cutOf(r.title, r.category, r.kind), unit: canonicalUnit(examUnit(r.category)), year: y, sem: semesterOf(r.title, r.category),
        real: r.kind === "past_paper" && !isWeekly(r.title, r.category), questions: r.question_count, examYear: r.exam_year || "", university: r.university,
      });
    }
    for (const p of papers) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      const count = [p.mcqs, p.essay_questions, p.short_answer_questions, p.long_answer_questions].reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
      out.push({
        id: p.id, title: shortTitle(p.title, p.category || ""), href: `/papers/${p.slug || p.id}`, slot: cutOf(`${p.title} ${p.exam_type || ""}`, p.category || "", "past_paper"),
        unit: canonicalUnit(examUnit(p.category || "General")), year: Number(p.academic_year) || examYear(p.category || "", p.title), sem: semesterOf(p.title, p.category || ""),
        real: true, questions: count, examYear: String(p.exam_year || ""), university: null,
      });
    }
    for (const c of shared) {
      out.push({
        id: `shared-${c.slug}`, title: c.title, href: `/contributed/${c.slug}`, slot: cutOf(`${c.assessment} ${c.title}`, "", "past_paper"),
        unit: canonicalUnit(c.unit), year: c.year, sem: semesterOf(c.title, ""), real: true, questions: c.question_count, examYear: c.exam_year || "", university: c.university,
      });
    }
    return out;
  }, [rows, papers, shared]);

  const scoped = useMemo(() => items.filter((i) => i.year === year
    && (allUniversities || !i.university || isMku(i.university))), [items, year, allUniversities]);
  const units = useMemo(() => {
    const n = new Map<string, number>();
    for (const i of scoped) n.set(i.unit, (n.get(i.unit) || 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]);
  }, [scoped]);
  const unit = unitParam && units.some(([u]) => u === unitParam) ? unitParam : "";
  const visible = useMemo(() => {
    const needles = q.toLowerCase().split(/\s+/).filter(Boolean);
    return scoped.filter((i) => (!unit || i.unit === unit) && (sem === 0 || i.sem === null || i.sem === sem)
      && needles.every((w) => `${i.title} ${i.unit} ${i.examYear}`.toLowerCase().includes(w)));
  }, [scoped, unit, sem, q]);

  const bySlot = useMemo(() => {
    const map = new Map<CutSlot, Item[]>();
    for (const s of SLOTS) map.set(s, []);
    for (const i of visible) map.get(i.slot)!.push(i);
    for (const list of map.values()) list.sort((a, b) => Number(b.real) - Number(a.real) || Number(b.examYear) - Number(a.examYear));
    return map;
  }, [visible]);
  const realCount = visible.filter((i) => i.real).length;
  const set = (key: string, value: string | null) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); if (key === "year") next.delete("unit"); setParams(next, { replace: true }); };
  const chip = (on: boolean) => `shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"}`;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-20 pt-8 sm:px-6">
      <header className="mb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Exam revision</p>
        <h1 className="mt-1 font-serif text-3xl font-bold leading-tight text-foreground sm:text-4xl">Revise by CAT, from real past papers</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">Pick your year and unit. Every real past paper and practice set is laid out as CAT 1, CAT 2, CAT 3 and the end-of-semester exam, so you can work through them in the order you will sit them.</p>
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary"><CalendarClock className="h-4 w-4" aria-hidden /> Showing semester {sem || "all"}{sem === autoSem ? " (this semester)" : ""}</p>
      </header>

      <section aria-label="Filters" className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Year">
          {YEARS.map((y) => <button key={y} type="button" role="tab" aria-selected={y === year} className={chip(y === year)} onClick={() => set("year", String(y))}>Year {y}</button>)}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Semester">
          {([1, 2, 3] as const).map((s) => <button key={s} type="button" role="tab" aria-selected={s === sem} className={chip(s === sem)} onClick={() => set("sem", String(s))}>Semester {s}{s === autoSem ? " · now" : ""}</button>)}
          <button type="button" role="tab" aria-selected={sem === 0} className={chip(sem === 0)} onClick={() => set("sem", "all")}>All semesters</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a unit, topic or year, e.g. surgery 2024" aria-label="Search papers" className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm outline-none focus:border-primary" />
          </label>
          <select value={unit} onChange={(e) => set("unit", e.target.value || null)} aria-label="Unit" className="h-10 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="">All units ({scoped.length})</option>
            {units.map(([u, n]) => <option key={u} value={u}>{u} ({n})</option>)}
          </select>
          <button type="button" className={chip(!allUniversities)} onClick={() => setAllUniversities(!allUniversities)} aria-pressed={!allUniversities}>{allUniversities ? "All universities" : "MKU material"}</button>
        </div>
      </section>

      {rows === null && <div className="mt-6 space-y-3" aria-busy="true">{[0, 1, 2].map((n) => <div key={n} className="h-24 animate-pulse rounded-2xl border border-border bg-muted/40" />)}</div>}

      {rows !== null && failed && papers.length === 0 && (
        <div role="alert" className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm text-foreground">
          The library could not be loaded just now. Nothing was deleted; please try again in a moment.
          <button type="button" onClick={() => window.location.reload()} className="ml-3 font-bold text-primary underline">Try again</button>
        </div>
      )}

      {rows !== null && !(failed && papers.length === 0) && (
        <>
          <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><FileText className="h-4 w-4" aria-hidden /> {realCount} real past paper{realCount === 1 ? "" : "s"}</span>
            <span className="inline-flex items-center gap-1.5"><Sparkles className="h-4 w-4" aria-hidden /> {visible.length - realCount} practice set{visible.length - realCount === 1 ? "" : "s"}</span>
          </p>
          {visible.length === 0 && (
            <div className="mt-4 rounded-2xl border border-dashed border-border p-8 text-center">
              <BookOpenCheck className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
              <p className="mt-3 font-semibold text-foreground">Nothing here yet for this selection</p>
              <p className="mt-1 text-sm text-muted-foreground">Try “All semesters”, another unit, or add a paper you have so your classmates can revise from it.</p>
              <Link to="/contribute" className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"><Upload className="h-4 w-4" aria-hidden /> Add a past paper</Link>
            </div>
          )}
          <div className="mt-4 space-y-8">
            {SLOTS.map((slot) => {
              const list = bySlot.get(slot) || [];
              if (!list.length) return null;
              return (
                <section key={slot} aria-labelledby={`slot-${slot}`}>
                  <h2 id={`slot-${slot}`} className="mb-3 flex items-baseline gap-2 font-serif text-xl font-bold text-foreground">{slot}<span className="text-sm font-sans font-semibold text-muted-foreground">{list.length}</span></h2>
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {list.slice(0, 24).map((i) => (
                      <li key={i.id}>
                        <Link to={i.href} className="group flex h-full flex-col rounded-2xl border border-border bg-card p-4 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md">
                          <span className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider">
                            <span className={i.real ? "rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300" : "rounded-full bg-sky-500/15 px-2 py-0.5 text-sky-700 dark:text-sky-300"}>{i.real ? "Real past paper" : "Practice"}</span>
                            {i.examYear && <span className="text-muted-foreground">{i.examYear}</span>}
                          </span>
                          <span className="mt-2 font-serif text-base font-bold leading-snug text-foreground">{i.title}</span>
                          <span className="mt-auto flex items-center justify-between pt-3 text-xs font-semibold text-muted-foreground">
                            <span className="inline-flex items-center gap-1"><ListChecks className="h-3.5 w-3.5" aria-hidden /> {i.questions} question{i.questions === 1 ? "" : "s"} · {i.unit}</span>
                            <ArrowRight className="h-4 w-4 text-primary transition-transform group-hover:translate-x-0.5" aria-hidden />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}

      <aside className="mt-12 rounded-2xl border border-border bg-gradient-to-br from-primary/10 to-transparent p-6">
        <h2 className="font-serif text-xl font-bold text-foreground">Got a paper we do not have?</h2>
        <p className="mt-1 text-sm text-muted-foreground">Add it as a PDF or Word file. We read the questions, check it is not already here, file it under the right unit and CAT, and delete your file. Your classmates get the text.</p>
        <Link to="/contribute" className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"><Upload className="h-4 w-4" aria-hidden /> Add a paper</Link>
      </aside>
    </main>
  );
}
