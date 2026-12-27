import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, ZoomIn } from "lucide-react";
import registry from "@/data/libraries.json";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import PageBand from "@/components/PageBand";
import ShareButton from "@/components/ShareButton";
import { timetableMeta } from "@/lib/libraryMeta";
import { updateMetaTags, SITE_URL } from "@/lib/seo";
import { YEAR_TEACHING_STAFF } from "@/lib/timetable2026";
import { useTimetable } from "@/lib/siteConfig";
import { PAPER_NOTES, TRIMESTER_LABEL, trimesterOf } from "@/data/staticNotes";

const pageUrl = (n: number) => `${import.meta.env.BASE_URL}timetable/p-${String(n).padStart(2, "0")}.jpg`;

/** /timetable/year-1 … /timetable/year-6 — the official Sept–Dec 2026 timetable, one shareable page per year. */
export default function YearTimetable() {
  const { year } = useParams();
  const tt = registry.timetables.years.find((y) => y.slug === year);
  const [zoom, setZoom] = useState<number | null>(null);
  const schedules = useTimetable(tt?.year ?? 1);
  const meta = useMemo(() => (tt ? timetableMeta(registry, tt) : null), [tt]);
  const nowTrimester = trimesterOf(new Date());
  const yearPapers = useMemo(() => PAPER_NOTES.filter((p) => p.year === tt?.year && p.paper.trimester === nowTrimester).sort((a, b) => (b.paper.sat ?? "").localeCompare(a.paper.sat ?? "")), [tt, nowTrimester]);

  useEffect(() => {
    if (!meta) return;
    updateMetaTags({ title: meta.title, description: meta.description, image: `${SITE_URL}${meta.ogImage}`, url: `${SITE_URL}${meta.path}`, type: "website", keywords: meta.keywords });
    window.scrollTo({ top: 0 });
  }, [meta]);

  if (!tt || !meta) return <Navigate to="/timetable/year-1" replace />;
  const t = registry.timetables;
  const staff = YEAR_TEACHING_STAFF[tt.year] ?? [];
  const hasLibrary = registry.libraries.some((l) => l.year === tt.year);

  return (
    <div className="pb-16">
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: `Year ${tt.year}`, to: `/year/${tt.year}` }, { label: "Timetable" }]}
        title={meta.h1} lead={`${t.term}, ${t.period}. ${tt.intake}, School of Medicine.`}
        aside={<ShareButton url={`${SITE_URL}${meta.path}`} title={meta.title} text={meta.shareText} />}
        links={t.years.map((y) => ({ to: `/timetable/${y.slug}`, label: `Year ${y.year}` }))} here={`/timetable/${tt.slug}`}
      />
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-6 sm:py-8">
        <dl className="grid border-t border-border sm:grid-cols-3 sm:gap-x-10">
          {t.dates.map((d) => <div key={d.label} className="flex items-baseline justify-between gap-3 border-b border-border py-3 sm:block"><dt className="text-sm text-muted-foreground">{d.label}</dt><dd className="font-serif text-lg font-bold sm:text-xl">{d.value}</dd></div>)}
        </dl>
        <section aria-labelledby="official-pages">
          <h2 id="official-pages" className="font-serif text-2xl font-bold">The official timetable</h2>
          <p className="mt-1 text-sm text-muted-foreground">Tap a page to enlarge it. {tt.year >= 4 ? "Clinical years rotate in groups, so find your group and rotation in the grids." : "Find your group (A, B or C) in each grid."}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {tt.pages.map((p, i) => (
              <button key={p} type="button" onClick={() => setZoom(i)} className="group relative overflow-hidden rounded-xl border border-border bg-card text-left transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[var(--shadow-elevated)]" aria-label={`Open page ${i + 1} of ${tt.pages.length}`}>
                <img src={pageUrl(p)} alt={`Year ${tt.year} timetable, page ${i + 1} of ${tt.pages.length}`} loading={i < 4 ? "eager" : "lazy"} decoding="async" className="aspect-[22/17] w-full bg-white object-cover object-top" />
                <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-[10px] font-bold text-white opacity-0 transition-opacity group-hover:opacity-100"><ZoomIn className="h-3 w-3" /> Enlarge</span>
                <span className="block px-3 py-2 text-sm font-semibold text-muted-foreground">Page {i + 1} of {tt.pages.length}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Source: {t.source}. Lecturers’ personal phone numbers are left out. Timetables can change, so confirm with your department or the notice board.</p>
        </section>

        {yearPapers.length > 0 && (
          <section aria-labelledby="papers-for-trimester">
            <h2 id="papers-for-trimester" className="font-serif text-2xl font-bold">Past papers for this trimester</h2>
            <p className="mt-1 text-sm text-muted-foreground">{TRIMESTER_LABEL[nowTrimester]}. {yearPapers.length} Year {tt.year} past paper{yearPapers.length === 1 ? "" : "s"} from this part of the year, with answers, so you can practise what this trimester's units have asked.</p>
            <ul className="mt-3 grid border-t border-border sm:grid-cols-2 sm:gap-x-10">
              {yearPapers.map((p) => <li key={p.slug} className="border-b border-border"><Link to={`/notes/${p.slug}`} className="block py-3 text-[15px] font-semibold hover:text-primary">{p.title}<span className="block text-sm font-normal text-muted-foreground">{p.paper.satLabel} · {p.unit}</span></Link></li>)}
            </ul>
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold"><Link to={`/papers?trim=${nowTrimester}`} className="text-primary hover:underline">All trimester {nowTrimester} papers</Link><Link to="/papers?view=coverage" className="text-primary hover:underline">Topics asked and not yet asked</Link></p>
          </section>
        )}

        {schedules.length > 0 && (
          <section aria-labelledby="text-timetable">
            <h2 id="text-timetable" className="font-serif text-2xl font-bold">Text version</h2>
            <p className="mt-1 text-sm text-muted-foreground">Easy to read on a phone and to search. Entries follow the order of the official grid.</p>
            {tt.year === 4 && <p className="mt-1 text-sm text-muted-foreground">Year 4 clinical rotations take place at Thika Level 5 Hospital.</p>}
            <div className="mt-4 space-y-3">
              {schedules.map((table) => (
                <details key={table.label} className="overflow-hidden rounded-2xl border border-border bg-card" open={schedules.length === 1}>
                  <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-foreground">{table.label}</summary>
                  <div className="overflow-x-auto border-t border-border">
                    <table className="w-full min-w-[640px] border-collapse text-sm">
                      <thead><tr className="bg-muted/50 text-left"><th className="p-2">Day</th><th className="p-2">Group</th><th className="p-2">Sessions (in time order)</th></tr></thead>
                      <tbody>
                        {table.rows.map((row, i) => (
                          <tr key={`${row.day}-${row.group ?? ""}-${i}`} className="border-t border-border align-top">
                            <td className="whitespace-nowrap p-2 font-bold">{row.day}</td>
                            <td className="p-2 font-bold text-primary">{row.group || "All"}</td>
                            <td className="p-2"><div className="flex flex-wrap gap-1.5">{row.entries.map((e, k) => <span key={`${e}-${k}`} className="rounded-md border border-border bg-background px-2 py-1 font-medium">{e}</span>)}</div></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              ))}
            </div>
          </section>
        )}

        {staff.length > 0 && (
          <section aria-labelledby="teaching-staff">
            <h2 id="teaching-staff" className="font-serif text-2xl font-bold">Teaching staff this trimester</h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">{staff.join(", ")}.</p>
          </section>
        )}

        <section>
          <h2 className="font-serif text-2xl font-bold">For Year {tt.year}</h2>
          <ul className="mt-3 grid border-t border-border sm:grid-cols-2 sm:gap-x-10">
            {[hasLibrary && { to: `/library/year-${tt.year}`, title: "Notes and past papers", text: "Slides, textbooks and past papers, sorted by subject" }, tt.year <= 4 && { to: `/course-outlines/year-${tt.year}`, title: "Course outlines", text: "Tick off topics as you revise" }, { to: `/year/${tt.year}`, title: `Everything for Year ${tt.year}`, text: "Units, MCQs, cards and exams" }].map((l) => l && (
              <li key={l.to} className="border-b border-border"><Link to={l.to} className="group flex items-center justify-between gap-3 py-3.5"><span><span className="block font-semibold group-hover:text-primary">{l.title}</span><span className="block text-sm text-muted-foreground">{l.text}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden /></Link></li>
            ))}
          </ul>
        </section>
        <p className="text-sm text-muted-foreground">{registry.credit}</p>
      </div>

      <Dialog open={zoom !== null} onOpenChange={(o) => { if (!o) setZoom(null); }}>
        <DialogContent className="flex max-h-[94dvh] w-[96vw] max-w-6xl flex-col gap-2 overflow-hidden p-3 sm:p-4">
          <DialogTitle className="pr-8 text-sm font-bold">Year {tt.year} timetable, page {(zoom ?? 0) + 1} of {tt.pages.length}</DialogTitle>
          <DialogDescription className="sr-only">Enlarged page of the official timetable</DialogDescription>
          {zoom !== null && (
            <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-white">
              <img src={pageUrl(tt.pages[zoom])} alt={`Year ${tt.year} timetable page ${zoom + 1}`} className="mx-auto h-auto w-full max-w-[1320px]" />
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <button type="button" disabled={zoom === null || zoom <= 0} onClick={() => setZoom((z) => (z === null ? z : z - 1))} className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-xs font-bold disabled:opacity-40"><ChevronLeft className="h-4 w-4" /> Previous</button>
            {zoom !== null && <a href={pageUrl(tt.pages[zoom])} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-primary hover:underline">Open full size</a>}
            <button type="button" disabled={zoom === null || zoom >= tt.pages.length - 1} onClick={() => setZoom((z) => (z === null ? z : z + 1))} className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-xs font-bold disabled:opacity-40">Next <ChevronRight className="h-4 w-4" /></button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
