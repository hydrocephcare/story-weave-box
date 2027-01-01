import { useCampusPlan } from "@/lib/campus";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import PageBand from "@/components/PageBand";
import PictureRow, { CountTabs, MoreButton, rowGrid } from "@/components/PictureRow";
import { loadPublishedResources, type ResourceKind, type ResourceRow } from "@/components/RecentlyPublished";
import { useScopedYear } from "@/hooks/useMyYear";
import { sameExamUnit } from "@/lib/examMeta";
import { usePictures } from "@/lib/pictures";

const TYPES: { value: "all" | ResourceKind; label: string }[] = [
  { value: "all", label: "Everything" }, { value: "Study note", label: "Notes" }, { value: "MCQ bank", label: "MCQs" },
  { value: "CAT", label: "CATs" }, { value: "Timed exam", label: "Timed exams" }, { value: "Past paper", label: "Past papers" },
  { value: "Essay / SAQ", label: "Essays and short answers" }, { value: "Flashcards", label: "Flashcards" },
  { value: "Clinical case", label: "Clinical cases" }, { value: "OSCE", label: "OSCEs" }, { value: "Student story", label: "Stories" },
];
const KIND_NAME: Partial<Record<ResourceKind, string>> = { "Study note": "Note", "MCQ bank": "MCQs", "Essay / SAQ": "Essays and short answers" };
const STEP = 40;

const day = (d: number | Date) => new Date(d).setHours(0, 0, 0, 0);
function when(at: number): string {
  const days = Math.round((day(Date.now()) - day(at)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "This week";
  return new Date(at).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

/** /recent: everything new on the site in one list, newest first. */
export default function RecentlyAdded() {
  const [params, setParams] = useSearchParams();
  const { year: scopedYear } = useScopedYear();
  const plan = useCampusPlan();
  const requested = plan ? params.get("year") : null;
  const year = requested === "all" ? null : Number(requested) || scopedYear || null;
  const unit = params.get("unit") ?? "";
  const [rows, setRows] = useState<ResourceRow[] | null>(null);
  const [type, setType] = useState<"all" | ResourceKind>("all");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(STEP);
  const pictures = { a: usePictures("article"), m: usePictures("mcq"), f: usePictures("flashcard"), e: usePictures("essay") };

  useEffect(() => { let on = true; void loadPublishedResources().then((r) => { if (on) setRows(r); }); return () => { on = false; }; }, []);
  useEffect(() => setShown(STEP), [year, type, unit, q]);
  const set = (key: string, value: string | null) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); if (key === "year") next.delete("unit"); setParams(next, { replace: true }); };

  const all = useMemo(() => rows ?? [], [rows]);
  const inYear = useMemo(() => all.filter((r) => !year || r.year === year), [all, year]);
  const units = useMemo(() => {
    const names = [...new Set(inYear.map((r) => r.unit).filter(Boolean))].sort();
    return names.filter((n, i) => !names.slice(0, i).some((before) => sameExamUnit(n, before)));
  }, [inYear]);
  const scoped = useMemo(() => {
    const needles = q.toLowerCase().split(/\s+/).filter(Boolean);
    return inYear.filter((r) => (!unit || sameExamUnit(r.unit, unit)) && needles.every((w) => `${r.title} ${r.unit} ${r.kind}`.toLowerCase().includes(w)));
  }, [inYear, unit, q]);
  const list = useMemo(() => (type === "all" ? scoped : scoped.filter((r) => r.kind === type)), [scoped, type]);
  const groups = useMemo(() => {
    const m = new Map<string, ResourceRow[]>();
    for (const r of list.slice(0, shown)) { const k = when(r.at); (m.get(k) ?? m.set(k, []).get(k)!).push(r); }
    return [...m.entries()];
  }, [list, shown]);
  const pictureOf = (r: ResourceRow) => { const [kind, id] = r.key.split(":"); return pictures[kind as keyof typeof pictures]?.(id) ?? null; };

  return (
    <main>
      <Helmet>
        <title>{year ? `Year ${year} latest resources` : "Latest medical study resources"} | OmpathStudy</title>
        <meta name="description" content="Browse the newest published medical notes, MCQ banks, CATs, timed exams, past papers, essays, SAQ practice, flashcards, OSCEs and clinical cases." />
        <link rel="canonical" href="https://www.ompathstudy.com/recent" />
      </Helmet>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Latest updates" }]}
        title="Latest updates"
        lead="Every new note, question set, paper and card deck, newest first."
        search={{ value: q, onChange: setQ, placeholder: "Search what is new, for example paediatrics" }}
        tabs={[{ value: null, label: "All years" }, ...[1, 2, 3, 4, 5, 6].map((y) => ({ value: y, label: `Year ${y}`, count: rows ? all.filter((r) => r.year === y).length : undefined }))]}
        tab={year} onTab={(y) => set("year", y ? String(y) : "all")}
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        <div className="flex flex-col-reverse gap-3 lg:flex-row lg:items-end lg:gap-6">
          <div className="min-w-0 flex-1"><CountTabs label="Type" value={type} onChange={setType} tabs={TYPES.map((t) => ({ ...t, count: rows ? (t.value === "all" ? scoped.length : scoped.filter((r) => r.kind === t.value).length) : undefined }))} /></div>
          {units.length > 1 && <select value={unit} onChange={(e) => set("unit", e.target.value || null)} aria-label="Unit" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm sm:w-64"><option value="">All subjects</option>{units.map((u) => <option key={u} value={u}>{u}</option>)}</select>}
        </div>

        {rows === null ? (
          <div className={`mt-6 ${rowGrid}`} aria-busy="true">{Array.from({ length: 10 }, (_, i) => <div key={i} className="flex items-center gap-3.5 border-b border-border py-3"><span className="h-14 w-14 animate-pulse rounded-lg bg-muted" /><span className="h-4 flex-1 animate-pulse rounded bg-muted" /></div>)}</div>
        ) : list.length === 0 ? (
          <p className="mt-12 text-center text-muted-foreground">Nothing new matches that yet. <Link to="/search" className="font-semibold text-primary hover:underline">Search the whole site</Link></p>
        ) : groups.map(([name, items]) => (
          <section key={name} className="mt-8 first-of-type:mt-6">
            <h2 className="font-serif text-xl font-bold sm:text-2xl">{name}</h2>
            <ul className={`mt-1 ${rowGrid}`}>{items.map((r) => (
              <li key={r.key} className="min-w-0"><PictureRow to={r.to} title={r.title} picture={pictureOf(r)} iconFrom={`${r.unit} ${r.title}`} detail={[KIND_NAME[r.kind] ?? r.kind, r.unit, plan && !year && r.year ? `Year ${r.year}` : ""].filter(Boolean).join(" · ")} /></li>
            ))}</ul>
          </section>
        ))}
        <MoreButton left={list.length - shown} onClick={() => setShown((n) => n + STEP)} />
      </div>
    </main>
  );
}
