import { forReader, useCampusPlan } from "@/lib/campus";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import PageBand from "@/components/PageBand";
import { rowGrid } from "@/components/PictureRow";
import UnitPhotoTile from "@/components/UnitPhotoTile";
import { photosOnce } from "@/components/UnitTile";
import { STATIC_NOTES as ALL_NOTES, groupNotes, type StaticNote } from "@/data/staticNotes";
import { updateMetaTags } from "@/lib/seo";
import { useMyYear } from "@/hooks/useMyYear";
import { useAuth } from "@/hooks/useAuth";
import { allReads } from "@/lib/readLog";
import { IMED, isPublished } from "@/data/imed";
import { unfinished } from "@/lib/noteProgress";
import DailyQuestion from "@/components/DailyQuestion";
import { savedNotes } from "@/lib/savedNotes";
import { getUnitsForYear, unitPath, type Unit } from "@/lib/academic";

/** Past papers are not study notes: they are on /papers. */
const NOTES = ALL_NOTES.filter((n) => !n.paper);
const YEARS = [1, 2, 3, 4, 5, 6];
const isBank = (n: StaticNote) => /question bank/i.test(`${n.group ?? ""} ${n.title}`);

/** /notes: every note that ships with the site. Pick a year, then a unit (a folder), then a note. A tick marks notes you have read properly. */
export default function StaticNotesIndex() {
  const [params, setParams] = useSearchParams();
  const plan = useCampusPlan();
  const { year: myYear } = useMyYear();
  const { user } = useAuth();
  const fromUrl = Number(params.get("year")) || null;
  const [year, setYear] = useState<number>(fromUrl ?? myYear ?? 4);
  const unit = params.get("unit");
  const [q, setQ] = useState("");
  useEffect(() => { if (fromUrl) setYear(fromUrl); }, [fromUrl]);
  useEffect(() => { updateMetaTags({ title: "Medical Study Notes by Subject | Ompath Study", description: "Study notes organised by subject: internal medicine by system, psychiatry, paediatrics, obstetrics and gynaecology, surgery and clinical pharmacology, each with a contents list and practice questions." }); }, []);

  // the year's course units (lectures, notes, MCQs, essays and past papers for each), from the course outline
  const [courseUnits, setCourseUnits] = useState<Unit[]>([]);
  useEffect(() => { let on = true; setCourseUnits([]); if (!plan) return; getUnitsForYear(year).then((u) => { if (on) setCourseUnits(u.filter((x) => x.published !== false)); }).catch(() => undefined); return () => { on = false; }; }, [year, plan]);

  const read = useMemo(() => new Set(allReads(user?.id).map((r) => r.p)), [user?.id]);
  const done = (n: StaticNote) => read.has(`/notes/${n.slug}`);
  const needles = q.toLowerCase().split(/\s+/).filter(Boolean);
  const searching = needles.length > 0;
  const count = (y: number) => NOTES.filter((n) => n.year === y).length;

  const ofYear = useMemo(() => NOTES.filter((n) => !plan || n.year === year), [year, plan]);
  const units = useMemo(() => groupNotes(ofYear), [ofYear]);
  const matches = useMemo(() => (searching ? NOTES.filter((n) => needles.every((w) => `${n.title} ${n.unit} ${n.group ?? ""} ${n.description}`.toLowerCase().includes(w))) : []), [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = unit ? units.filter((u) => u.unit === unit) : [];
  const photos = useMemo(() => photosOnce(units.map((u) => u.unit)), [units]);
  const switchYear = (y: number) => { setYear(y); setQ(""); setParams({ year: String(y) }, { replace: true }); };

  const resume = useMemo(() => unfinished(user?.id), [user?.id]);
  const shelf = useMemo(() => savedNotes(user?.id).map((slug) => NOTES.find((n) => n.slug === slug)).filter((n): n is StaticNote => Boolean(n)).slice(0, 6), [user?.id]);
  const fresh = useMemo(() => [...NOTES].sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 6), []);
  const imedWritten = IMED.reduce((a, s) => a + s.topics.filter(isPublished).length, 0);
  const imedTotal = IMED.reduce((a, s) => a + s.topics.length, 0);

  const noteRow = (n: StaticNote, where = false) => (
    <li key={n.slug} className="min-w-0">
      <Link to={`/notes/${n.slug}`} className="group flex h-full items-start gap-3.5 border-b border-border py-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-snug group-hover:text-primary">{forReader(n.title, plan)}</span>
          <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">{where ? `${plan ? `Year ${n.year} · ` : ""}${n.group ?? n.unit}` : forReader(n.description, plan)}</span>
        </span>
        {done(n) ? <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400"><Check className="h-4 w-4" aria-hidden /> Read</span> : isBank(n) ? <span className="mt-0.5 shrink-0 text-[13px] text-muted-foreground">Questions</span> : <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/60 group-hover:text-primary" aria-hidden />}
      </Link>
    </li>
  );
  const h2 = "font-serif text-2xl font-bold";
  const current = open[0];

  return (
    <main>
      <PageBand
        crumbs={current && !searching ? [{ label: "Home", to: "/" }, { label: "Study notes", to: plan ? `/notes?year=${year}` : "/notes" }, { label: current.unit }] : [{ label: "Home", to: "/" }, { label: "Study notes" }]}
        title={current && !searching ? current.unit : "Study notes"}
        lead={current && !searching ? `${plan ? `Year ${year}. ` : ""}${current.groups.flatMap((g) => g.notes).length} notes, each with a contents list and practice questions.` : `${NOTES.length} notes, each with a contents list and practice questions.`}
        search={{ value: q, onChange: setQ, placeholder: "Search every note, for example asthma or malaria" }}
        tabs={YEARS.map((y) => ({ value: y, label: `Year ${y}`, count: count(y) || undefined }))} tab={year} onTab={(y) => switchYear(y ?? 4)}
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        {searching ? (
          <section aria-label="Search results">
            <h2 className={h2}>{matches.length} note{matches.length === 1 ? "" : "s"} found</h2>
            {matches.length === 0 ? <p className="mt-2 text-muted-foreground">Try a shorter word, or <Link to={`/search?q=${encodeURIComponent(q)}`} className="font-semibold text-primary hover:underline">search the whole site</Link>.</p> : <ul className={`mt-1 ${rowGrid}`}>{matches.map((n) => noteRow(n, true))}</ul>}
          </section>
        ) : current ? (
          <>
            {current.groups.map((g) => (
              <section key={g.group} className="mb-10">
                {(current.groups.length > 1 || g.group !== current.unit) && <h2 className={h2}>{g.group} <span className="font-sans text-base font-normal text-muted-foreground">{g.notes.length}</span></h2>}
                <ul className={`mt-1 ${rowGrid}`}>{g.notes.map((n) => noteRow(n))}</ul>
              </section>
            ))}
            {units.length > 1 && <Link to={plan ? `/notes?year=${year}` : "/notes"} className="font-semibold text-primary hover:underline">{plan ? `All Year ${year} units` : "All subjects"}</Link>}
          </>
        ) : (
          <div className="space-y-12">
            {resume.length > 0 && (
              <section aria-label="Continue reading">
                <h2 className={h2}>Continue reading</h2>
                <ul className={`mt-1 ${rowGrid}`}>{resume.map((p) => <li key={p.slug} className="min-w-0"><Link to={`/notes/${p.slug}`} className="group block border-b border-border py-3.5"><span className="flex items-baseline justify-between gap-3"><span className="min-w-0 text-[15px] font-semibold leading-snug group-hover:text-primary">{p.title}</span><span className="shrink-0 text-[13px] text-muted-foreground">{p.progress}%</span></span><span className="mt-2 block h-1 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-primary" style={{ width: `${p.progress}%` }} /></span></Link></li>)}</ul>
              </section>
            )}
            {units.length > 0 && (
              <section aria-label="Notes">
                <h2 className={h2}>{plan ? `Year ${year} notes` : "Choose a subject"}</h2>
                <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {units.map((u) => {
                    const list = u.groups.flatMap((g) => g.notes), d = list.filter(done).length;
                    return <li key={u.unit} className="min-w-0"><UnitPhotoTile name={u.unit} photo={photos.get(u.unit)} to={`/notes?${plan ? `year=${year}&` : ""}unit=${encodeURIComponent(u.unit)}`} detail={`${list.length} note${list.length === 1 ? "" : "s"}${d ? `, ${d} read` : ""}`} /></li>;
                  })}
                </ul>
                {(!plan || year === 4) && <p className="mt-4"><Link to="/imed" className="font-semibold text-primary hover:underline">Internal medicine, system by system</Link> <span className="text-muted-foreground">{imedWritten} of {imedTotal} topics written, with an exam roadmap.</span></p>}
              </section>
            )}
            {courseUnits.length > 0 && (
              <section aria-label={`Year ${year} course units`}>
                <h2 className={h2}>Year {year} course units</h2>
                <p className="mt-1 text-muted-foreground">Lectures, notes, MCQs, essays and past papers for a unit on one page.</p>
                <ul className={`mt-2 ${rowGrid}`}>{courseUnits.map((u) => <li key={u.id} className="min-w-0"><Link to={unitPath(year, u.slug)} className="group flex h-full items-center gap-3 border-b border-border py-3.5"><span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold leading-snug group-hover:text-primary">{u.name}</span>{u.course_code && <span className="block text-[13px] text-muted-foreground">{u.course_code}</span>}</span><ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/60 group-hover:text-primary" aria-hidden /></Link></li>)}</ul>
              </section>
            )}
            {shelf.length > 0 && <section aria-label="Saved for later"><h2 className={h2}>Saved for later</h2><ul className={`mt-1 ${rowGrid}`}>{shelf.map((n) => noteRow(n, true))}</ul></section>}
            <DailyQuestion />
            <section aria-label="New and updated"><h2 className={h2}>New and updated</h2><ul className={`mt-1 ${rowGrid}`}>{fresh.map((n) => noteRow(n, true))}</ul></section>
          </div>
        )}
      </div>
    </main>
  );
}
