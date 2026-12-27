import { useEffect, useMemo, useState } from "react";
import { siteRows, siteRpc } from "@/lib/site-data";
import { Link, useSearchParams } from "react-router-dom";
import { Upload } from "lucide-react";
import PageBand from "@/components/PageBand";
import PictureRow, { MoreButton, rowGrid } from "@/components/PictureRow";
import { usePictures } from "@/lib/pictures";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { updateMetaTags } from "@/lib/seo";
import { isPublicMcqSet } from "@/lib/content-policy";
import { canonicalUnit, examUnit, examYear, isWeekly, setPath, shortTitle, tidyTitle, type CatalogRow } from "@/lib/examMeta";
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
  const [open, setOpen] = useState<Set<CutSlot>>(new Set());
  const pictures = usePictures("mcq");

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
        real: r.kind === "past_paper" && !isWeekly(r.title, r.category), questions: r.question_count, examYear: /^(?:19|20)\d\d/.test(String(r.exam_year)) ? String(r.exam_year) : "", university: r.university,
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
      if (/course (?:outline|curriculum)/i.test(c.title)) continue;
      out.push({
        id: `shared-${c.slug}`, title: tidyTitle(c.title), href: `/contributed/${c.slug}`, slot: cutOf(`${c.assessment} ${c.title}`, "", "past_paper"),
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
  const choice = (on: boolean) => cn("rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors", on ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground");

  return (
    <main>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Past papers", to: "/papers" }, { label: "Revise by CAT" }]}
        title="Revise by CAT"
        lead="Real past papers and practice sets in the order you sit them: CAT 1, CAT 2, CAT 3, then the end of semester exam."
        search={{ value: q, onChange: setQ, placeholder: "Search a unit, topic or year, for example surgery 2024" }}
        tabs={YEARS.map((y) => ({ value: y, label: `Year ${y}` }))} tab={year} onTab={(y) => set("year", String(y))}
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        <section aria-label="Filters" className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap rounded-full bg-muted p-1" role="group" aria-label="Semester">
            {([1, 2, 3] as const).map((s) => <button key={s} type="button" aria-pressed={s === sem} className={choice(s === sem)} onClick={() => set("sem", String(s))}>Semester {s}</button>)}
            <button type="button" aria-pressed={sem === 0} className={choice(sem === 0)} onClick={() => set("sem", "all")}>All</button>
          </div>
          <select value={unit} onChange={(e) => set("unit", e.target.value || null)} aria-label="Unit" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm sm:w-72">
            <option value="">All units</option>
            {units.map(([u, n]) => <option key={u} value={u}>{u} ({n})</option>)}
          </select>
          <label className="inline-flex h-10 items-center gap-2 text-sm"><input type="checkbox" checked={!allUniversities} onChange={() => setAllUniversities(!allUniversities)} className="h-4 w-4 accent-[hsl(var(--primary))]" /> Only Mount Kenya University papers</label>
        </section>

        {rows === null && <div className={`mt-6 ${rowGrid}`} aria-busy="true">{Array.from({ length: 8 }, (_, i) => <div key={i} className="flex items-center gap-3.5 border-b border-border py-3"><span className="h-14 w-14 animate-pulse rounded-lg bg-muted" /><span className="h-4 flex-1 animate-pulse rounded bg-muted" /></div>)}</div>}

        {rows !== null && failed && papers.length === 0 && (
          <p role="alert" className="mt-8">The papers could not be loaded just now. <button type="button" onClick={() => window.location.reload()} className="font-bold text-primary underline">Try again</button></p>
        )}

        {rows !== null && !(failed && papers.length === 0) && (
          <>
            <p className="mt-5 text-[15px] text-muted-foreground">{realCount} real past paper{realCount === 1 ? "" : "s"} and {visible.length - realCount} practice set{visible.length - realCount === 1 ? "" : "s"}{sem ? ` for semester ${sem}${sem === autoSem ? ", the one you are in now" : ""}` : ""}.</p>
            {visible.length === 0 && <p className="mt-10 text-center text-muted-foreground">Nothing here yet. Choose “All” semesters or another unit.</p>}
            {SLOTS.map((slot) => {
              const list = bySlot.get(slot) || [];
              if (!list.length) return null;
              const few = open.has(slot) ? list : list.slice(0, 10);
              return (
                <section key={slot} aria-labelledby={`slot-${slot}`} className="mt-9">
                  <h2 id={`slot-${slot}`} className="font-serif text-2xl font-bold">{slot} <span className="font-sans text-base font-normal text-muted-foreground">{list.length}</span></h2>
                  <ul className={`mt-1 ${rowGrid}`}>
                    {few.map((i) => <li key={i.id} className="min-w-0"><PictureRow to={i.href} title={i.title} picture={pictures?.(i.id) ?? null} iconFrom={`${i.unit} ${i.title}`} detail={<><span className={i.real ? "font-semibold text-amber-700 dark:text-amber-300" : ""}>{i.real ? "Real past paper" : "Practice"}</span>{[i.unit, i.examYear, `${i.questions} question${i.questions === 1 ? "" : "s"}`].filter(Boolean).map((x) => ` · ${x}`).join("")}</>} /></li>)}
                  </ul>
                  <MoreButton left={list.length - few.length} onClick={() => setOpen((o) => new Set(o).add(slot))} />
                </section>
              );
            })}
          </>
        )}

        <section className="mt-14 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-border pt-8">
          <div className="max-w-2xl"><h2 className="font-serif text-2xl font-bold">Have a paper we do not?</h2><p className="mt-1 text-muted-foreground">Add it as a photo, PDF or Word file. We read the questions, put them under the right unit and CAT, and delete your file.</p></div>
          <Link to="/contribute" className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground hover:opacity-90"><Upload className="h-4 w-4" aria-hidden /> Add a paper</Link>
        </section>
      </div>
    </main>
  );
}
