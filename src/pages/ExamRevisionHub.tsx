import { useCampusPlan } from "@/lib/campus";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Upload } from "lucide-react";
import PageBand from "@/components/PageBand";
import PictureRow, { MoreButton, rowGrid } from "@/components/PictureRow";
import UnitExamRow from "@/components/UnitExamRow";
import { useMyYear } from "@/hooks/useMyYear";
import { SLOTS, currentSemester, slotName, unitsByExam, useExamItems, type CutSlot, type ExamItem } from "@/lib/examItems";
import { canonicalUnit } from "@/lib/examMeta";
import { usePictures } from "@/lib/pictures";
import { updateMetaTags } from "@/lib/seo";
import { isMku, useUniversity } from "@/lib/university";
import { cn } from "@/lib/utils";

export { currentSemester, cutOf, semesterOf, type CutSlot } from "@/lib/examItems";

const YEARS = [1, 2, 3, 4, 5, 6];
const FEW = 6;
type Part = { id: string; title: string; note?: string; cuts: { slot: CutSlot; list: ExamItem[] }[] };

/** Every exam we have for a year: the units first, the nearest exam on top, then each unit laid out semester by semester. Only what exists is shown. */
export default function ExamRevisionHub() {
  const [params, setParams] = useSearchParams();
  const { year: myYear } = useMyYear();
  const [uni] = useUniversity();
  const plan = useCampusPlan(), word = plan ? "unit" : "subject";
  const year = plan ? Number(params.get("year")) || myYear || 4 : null, ofYear = year ? `Year ${year} ` : "";
  const semParam = Number(params.get("sem"));
  const sem = [1, 2, 3].includes(semParam) ? semParam : 0;
  const [q, setQ] = useState("");
  const [allUniversities, setAllUniversities] = useState(!isMku(uni));
  const [open, setOpen] = useState<Set<string>>(new Set());
  const { items, loading, failed } = useExamItems();
  const pictures = usePictures("mcq");
  const autoSem = currentSemester();

  useEffect(() => setAllUniversities(!isMku(uni)), [uni]);
  const scoped = useMemo(() => items.filter((i) => (!year || i.year === year) && (allUniversities || !i.university || isMku(i.university))), [items, year, allUniversities]);
  const units = useMemo(() => unitsByExam(scoped), [scoped]);
  const asked = params.get("unit") || "";
  const unit = units.find((u) => u.unit === asked || u.unit === canonicalUnit(asked))?.unit ?? "";
  useEffect(() => {
    updateMetaTags({
      title: unit ? `${unit} exams${year ? `, Year ${year}` : ""}: CATs and past papers` : year ? `Year ${year} exams by semester: CATs, main exams and past papers` : "Exam papers by subject: tests, main exams and past papers",
      description: `${unit || (year ? `Year ${year}` : "Subject by subject")} exam revision for medical students: real CAT 1, CAT 2, CAT 3 and main exam papers, with practice questions and answers.`,
    });
  }, [unit, year]);

  const needles = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = needles.length ? scoped.filter((i) => (!unit || i.unit === unit) && needles.every((w) => `${i.title} ${i.unit} ${i.examYear}`.toLowerCase().includes(w))) : [];
  const own = useMemo(() => scoped.filter((i) => i.unit === unit).sort((a, b) => Number(b.real) - Number(a.real) || Number(b.examYear) - Number(a.examYear)), [scoped, unit]);
  const parts = useMemo<Part[]>(() => {
    const cutsOf = (list: ExamItem[], slots: CutSlot[]) => slots.map((slot) => ({ slot, list: list.filter((i) => i.slot === slot) })).filter((c) => c.list.length);
    const exams = own.filter((i) => i.slot !== "Practice and weekly exams");
    const out: Part[] = !plan ? [] : ([1, 2, 3] as const).map((s) => ({ id: `s${s}`, title: `Semester ${s}`, note: s === autoSem ? "The semester you are in now" : undefined, cuts: cutsOf(exams.filter((i) => i.sem === s), SLOTS.slice(0, 5)) }));
    out.push({ id: "s0", title: out.some((p) => p.cuts.length) ? "Semester not written on the paper" : "Exams", cuts: cutsOf(exams.filter((i) => !plan || i.sem === null), SLOTS.slice(0, 5)) });
    out.push({ id: "practice", title: `Practice for this ${word}`, note: "Question sets and weekly exams made from the notes", cuts: cutsOf(own, ["Practice and weekly exams"]) });
    return out.filter((p) => p.cuts.length && (!sem || p.id === `s${sem}` || p.id === "practice"));
  }, [own, sem, autoSem, plan, word]);
  const semesters = !plan ? [] : ([1, 2, 3] as const).filter((s) => own.some((i) => i.sem === s && i.slot !== "Practice and weekly exams"));

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key === "year") next.delete("unit");
    if (key !== "sem") next.delete("sem");
    setQ(""); setParams(next, { replace: key === "sem" });
  };
  const row = (i: ExamItem) => (
    <li key={i.id} className="min-w-0"><PictureRow to={i.href} title={i.title} picture={pictures?.(i.id) ?? null} iconFrom={`${i.unit} ${i.title}`} detail={<><span className={i.real ? "font-semibold text-amber-700 dark:text-amber-300" : ""}>{i.real ? "Real past paper" : "Practice"}</span>{[unit ? "" : i.unit, i.examYear, `${i.questions} question${i.questions === 1 ? "" : "s"}`].filter(Boolean).map((x) => ` · ${x}`).join("")}</>} /></li>
  );
  const near = units.filter((u) => plan && u.next && u.next.days <= 60), others = units.filter((u) => !near.includes(u));
  const real = scoped.filter((i) => i.real).length;

  return (
    <main>
      <PageBand
        crumbs={[{ label: "Past papers", to: "/papers" }, ...(unit ? [{ label: `${ofYear}${year ? "exams" : "Exams"}`, to: year ? `/exam-revision?year=${year}` : "/exam-revision" }, { label: unit }] : [{ label: "Exams" }])]}
        title={unit ? `${unit} exams` : year ? `Year ${year} exams` : "Exams by subject"}
        lead={unit ? `Every CAT and main exam we have for this ${word}${plan ? ", semester by semester" : ""}.` : plan ? "Choose a unit to see its CATs and main exams by semester. Units whose exam month is near come first." : "Choose a subject to see its tests, main exams and practice sets."}
        search={{ value: q, onChange: setQ, placeholder: unit ? `Search ${unit} exams` : `Search a ${word} or paper, for example surgery 2024` }}
        tabs={YEARS.map((y) => ({ value: y, label: `Year ${y}` }))} tab={year} onTab={(y) => set("year", String(y))}
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        {loading ? (
          <div className={rowGrid} aria-busy="true">{Array.from({ length: 8 }, (_, i) => <div key={i} className="flex items-center gap-3.5 border-b border-border py-3"><span className="h-14 w-14 animate-pulse rounded-lg bg-muted" /><span className="h-4 flex-1 animate-pulse rounded bg-muted" /></div>)}</div>
        ) : failed ? (
          <p role="alert" className="mt-8">The papers could not be loaded just now. <button type="button" onClick={() => window.location.reload()} className="font-bold text-primary underline">Try again</button></p>
        ) : needles.length ? (
          <>
            <p className="text-base text-muted-foreground">{found.length} {found.length === 1 ? "result" : "results"}{year ? ` in Year ${year}` : ""}{unit ? `${year ? "," : " in"} ${unit}` : ""}</p>
            <ul className={`mt-1 ${rowGrid}`}>{found.slice(0, 40).map(row)}</ul>
          </>
        ) : unit ? (
          <>
            {semesters.length > 1 && (
              <div className="flex gap-6 overflow-x-auto border-b border-border [scrollbar-width:none]" role="group" aria-label="Semester">
                {[0, ...semesters].map((s) => <button key={s} type="button" aria-pressed={sem === s} onClick={() => set("sem", s ? String(s) : null)} className={cn("-mb-px shrink-0 border-b-[3px] pb-2.5 text-base font-bold", sem === s ? "border-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{s ? `Semester ${s}` : "All semesters"}</button>)}
              </div>
            )}
            {parts.map((p) => (
              <section key={p.id} aria-labelledby={p.id} className="mt-10 first:mt-2">
                <div className="border-t-2 border-foreground pt-3"><h2 id={p.id} className="font-serif text-3xl font-bold">{p.title}</h2>{p.note && <p className="mt-0.5 text-base text-muted-foreground">{p.note}</p>}</div>
                {p.cuts.map((c) => {
                  const key = `${unit}-${p.id}-${c.slot}`, shown = open.has(key) ? c.list : c.list.slice(0, FEW);
                  return (
                    <div key={c.slot} className="mt-5">
                      {p.id !== "practice" && <h3 className="text-xl font-bold">{slotName(c.slot)}</h3>}
                      <ul className={`mt-1 ${rowGrid}`}>{shown.map(row)}</ul>
                      <MoreButton left={c.list.length - shown.length} onClick={() => setOpen((o) => new Set(o).add(key))} />
                    </div>
                  );
                })}
              </section>
            ))}
            {own.some((i) => i.byMonth) && <p className="mt-6 text-sm text-muted-foreground">Papers that give only a date are placed by the month they were sat.</p>}
          </>
        ) : units.length === 0 ? (
          <p className="py-10 text-center text-base text-muted-foreground">Nothing{year ? ` for Year ${year}` : ""} yet. Add a paper below and it will show here.</p>
        ) : (
          <>
            {near.length > 0 && <section aria-labelledby="near"><h2 id="near" className="font-serif text-2xl font-bold">Coming up</h2><p className="mt-0.5 text-base text-muted-foreground">Worked out from the months past papers were sat. Check your own timetable for the exact day.</p><ul className="mt-2 grid gap-x-12 md:grid-cols-2">{near.map((u) => <UnitExamRow key={u.unit} unit={u} year={year} />)}</ul></section>}
            <section aria-labelledby="units" className={near.length ? "mt-12" : ""}><h2 id="units" className="font-serif text-2xl font-bold">{near.length ? "Other units" : year ? `Year ${year} units` : "Subjects"}</h2><p className="mt-0.5 text-base text-muted-foreground">{real} real {real === 1 ? "paper" : "papers"} and {scoped.length - real} practice sets{year ? " in this year" : ""}</p><ul className="mt-2 grid gap-x-12 md:grid-cols-2">{others.map((u) => <UnitExamRow key={u.unit} unit={u} year={year} />)}</ul></section>
          </>
        )}
        {plan && isMku(uni) && !loading && <label className="mt-8 inline-flex min-h-10 cursor-pointer items-center gap-2 text-base"><input type="checkbox" checked={!allUniversities} onChange={() => setAllUniversities(!allUniversities)} className="h-4 w-4 accent-[hsl(var(--primary))]" /> Only Mount Kenya University papers</label>}

        <section className="mt-14 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-border pt-8">
          <div className="max-w-2xl"><h2 className="font-serif text-2xl font-bold">Have a paper we do not?</h2><p className="mt-1 text-muted-foreground">Add it as a photo, PDF or Word file. We read the questions, put them under the right {word} and CAT, and delete your file.</p></div>
          <Link to="/contribute" className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground hover:opacity-90"><Upload className="h-4 w-4" aria-hidden /> Add a paper</Link>
        </section>
      </div>
    </main>
  );
}
