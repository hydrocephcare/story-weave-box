import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { CheckCircle2, Circle } from "lucide-react";
import PageBand from "@/components/PageBand";
import UnitPhotoTile from "@/components/UnitPhotoTile";
import { photosOnce } from "@/components/UnitTile";
import { readPicture } from "@/lib/pictures";
import { bySystem, loadGraph, systemCounts } from "@/lib/connections";
import { SYSTEMS, systemById, type SystemId } from "@/lib/concepts";
import { NodeRow } from "@/components/ConnectedLearning";
import { useMyYear } from "@/components/StudyPanel";
import { Skeleton } from "@/components/ui/skeleton";
import { updateMetaTags } from "@/lib/seo";
import { getPublishedArticleSummaries } from "@/lib/store";

type Graph = Awaited<ReturnType<typeof loadGraph>>;

function useGraph() {
  const [g, setG] = useState<Graph | null | undefined>(undefined);
  useEffect(() => { let on = true; loadGraph().then((x) => { if (on) setG(x); }).catch(() => { if (on) setG(null); }); return () => { on = false; }; }, []);
  return g;
}

const YEARS = [null, 1, 2, 3, 4, 5, 6].map((y) => ({ value: y, label: y ? `Year ${y}` : "All years" }));

/** One illustration for each system, all by Scientific Animations on Wikimedia Commons. Kept out of the picture register (scripts/pictures/reserved.json) so that no other page shows them. */
const ORGAN: Record<string, string> = {
  "cardiovascular": "3/32/3D_still_showing_the_pericardium_layer.jpg",
  "respiratory": "f/ff/Respiratory_Tract.jpg",
  "gastrointestinal": "6/61/Sleeve_Gastrectomy_Surgery.jpg",
  "renal": "4/4d/3D_Medical_Animation_depicting_Kidney_Layers.jpg",
  "nervous": "b/b0/ADHD.jpg",
  "endocrine": "d/df/Hypothyroidism.jpg",
  "reproductive": "5/5b/Polycystic_Ovaries.jpg",
  "musculoskeletal": "4/4c/Bones_of_skeletal_system.jpg",
  "head-neck": "8/89/SAG_Parotid-Gland_191024_03.jpg",
  "blood-immunity": "c/c2/3D_Medical_Animation_Thrombophilia.jpg",
  "skin": "7/75/Integumentary_system.jpg",
  "cell-general": "f/fa/Cytokine_release.jpg",
  "infection": "6/63/Staphylococcus_Bacteria.jpg",
};

/** /study-map and /study-map/<system> — every system seen through anatomy, embryology, histology, physiology, pathology, drugs … in one place. */
export default function StudyMap() {
  const { system } = useParams();
  const g = useGraph();
  const [myYear] = useMyYear();
  const [year, setYear] = useState<number | null>(null);
  useEffect(() => { setYear(myYear >= 1 && myYear <= 6 ? myYear : null); }, [myYear]);

  const def = system ? SYSTEMS.find((s) => s.id === system) : undefined;
  useEffect(() => {
    updateMetaTags({
      title: def ? `${def.label}: anatomy, histology, physiology, pathology and drugs | OmpathStudy` : "Study by body system | OmpathStudy",
      description: def ? `${def.blurb}: notes, library files, outline topics and question banks for ${def.label.toLowerCase()} across anatomy, embryology, histology, physiology, biochemistry, pathology and pharmacology.` : "Choose a body system and see its anatomy, embryology, histology, physiology, pathology and pharmacology side by side.",
    });
    window.scrollTo({ top: 0 });
  }, [def]);

  if (system && !def) return <Navigate to="/study-map" replace />;

  return (
    <main className="min-h-dvh">
      <PageBand crumbs={[{ label: "Home", to: "/" }, ...(def ? [{ label: "Body systems", to: "/study-map" }, { label: def.label }] : [{ label: "Body systems" }])]}
        title={def ? def.label : "Study by body system"}
        lead={def ? `${def.blurb}. Start with structure and development, then function, disease and drugs.` : "Pick a system to see its anatomy, physiology, pathology, drugs and questions in one place."}
        tabs={YEARS} tab={year} onTab={setYear} />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        {g === undefined && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{[1, 2, 3, 4, 5, 6, 7, 8].map((i) => <Skeleton key={i} className="aspect-[4/3] rounded-xl" />)}</div>}
        {g === null && <p className="text-[15px] text-muted-foreground">The systems could not be loaded. Check your connection and refresh the page.</p>}
        {g && !def && <SystemGrid g={g} year={year} />}
        {!def && year !== null && year >= 4 && <Departments year={year} />}
        {g && def && <SystemHub g={g} system={def.id} year={year} />}
      </div>
    </main>
  );
}

/** From Year 4 the work is on the wards: the same map, but by department first (medicine, paediatrics, surgery ...) with what the site has for that year. */
function Departments({ year }: { year: number }) {
  const [rows, setRows] = useState<{ unit: string; n: number }[] | null>(null);
  useEffect(() => {
    let on = true;
    getPublishedArticleSummaries().then((all) => {
      const c = new Map<string, number>();
      for (const a of all) { const m = new RegExp("^Year\\s*" + year + "\\s*:\\s*(.+)$", "i").exec(String(a.category || "")); if (m) c.set(m[1].trim(), (c.get(m[1].trim()) ?? 0) + 1); }
      if (on) setRows([...c.entries()].map(([unit, n]) => ({ unit, n })).sort((a, b) => b.n - a.n));
    }).catch(() => { if (on) setRows([]); });
    return () => { on = false; };
  }, [year]);
  const y = encodeURIComponent("Year " + year);
  const photos = photosOnce((rows ?? []).map((r) => r.unit));
  if (rows !== null && !rows.length) return null;
  return (
    <section className="mt-12" aria-label={"Year " + year + " departments"}>
      <h2 className="font-serif text-2xl font-bold">Year {year} departments</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {rows === null ? [1, 2, 3, 4].map((i) => <Skeleton key={i} className="aspect-[4/3] rounded-xl" />)
          : rows.map(({ unit, n }) => <UnitPhotoTile key={unit} name={unit} photo={photos.get(unit)} detail={`${n} note${n === 1 ? "" : "s"}`} to={"/blog?year=" + y + "&unit=" + encodeURIComponent(unit)} />)}
      </div>
    </section>
  );
}

function SystemGrid({ g, year }: { g: Graph; year: number | null }) {
  const counts = useMemo(() => systemCounts(g, year), [g, year]);
  return (<>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {counts.map(({ system, total }) => { const o = ORGAN[system.id]; return <UnitPhotoTile key={system.id} name={system.label} photo={o ? readPicture(`C:${o}`)?.url(500) : undefined} detail={`${total.toLocaleString()} item${total === 1 ? "" : "s"}`} to={`/study-map/${system.id}`} />; })}
    </div>
    <p className="mt-3 text-xs text-muted-foreground">Illustrations by <a href="https://www.scientificanimations.com" target="_blank" rel="noreferrer" className="underline">Scientific Animations</a>, CC BY-SA 4.0.</p>
  </>  );
}

function SystemHub({ g, system, year }: { g: Graph; system: SystemId; year: number | null }) {
  const groups = useMemo(() => bySystem(g, system, year), [g, system, year]);
  const key = `ompath_path_${system}`;
  const [covered, setCovered] = useState<Set<string>>(new Set());
  const [more, setMore] = useState<Set<string>>(new Set());
  useEffect(() => { try { setCovered(new Set(JSON.parse(localStorage.getItem(key) ?? "[]"))); } catch { setCovered(new Set()); } }, [key]);
  const toggle = (id: string) => setCovered((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); try { localStorage.setItem(key, JSON.stringify([...n])); } catch { /* storage blocked */ } return n; });
  const done = groups.filter((x) => covered.has(x.discipline.id)).length;
  const def = systemById(system);

  if (!groups.length) return <p className="text-[15px] text-muted-foreground">Nothing on {def.label.toLowerCase()} {year ? `in Year ${year} ` : ""}yet. Choose All years to see the rest.</p>;
  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[230px_minmax(0,1fr)]">
      <nav aria-label="Subjects" className="lg:sticky lg:top-24 lg:self-start">
        <p className="text-sm text-muted-foreground">{done} of {groups.length} covered</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(done / groups.length) * 100}%` }} /></div>
        <ol className="-mx-5 mt-3 flex gap-1 overflow-x-auto px-5 lg:mx-0 lg:block lg:px-0" style={{ scrollbarWidth: "none" }}>
          {groups.map((x) => <li key={x.discipline.id} className="shrink-0"><a href={`#lens-${x.discipline.id}`} className="flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground lg:-mx-3 lg:whitespace-normal">{x.discipline.label}{covered.has(x.discipline.id) && <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-label="covered" />}</a></li>)}
        </ol>
      </nav>

      <div className="min-w-0 space-y-10">
        {groups.map(({ discipline, items }) => {
          const shown = more.has(discipline.id) ? items : items.slice(0, 8);
          const on = covered.has(discipline.id);
          return (
            <section key={discipline.id} id={`lens-${discipline.id}`} className="scroll-mt-24">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-serif text-2xl font-bold">{discipline.label} <span className="font-sans text-base font-normal text-muted-foreground">{items.length}</span></h2>
                  <p className="text-[15px] text-muted-foreground">{discipline.question}</p>
                </div>
                <button type="button" onClick={() => toggle(discipline.id)} aria-pressed={on} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-[13px] font-semibold ${on ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}>{on ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />} {on ? "Covered" : "Mark covered"}</button>
              </div>
              <div className="mt-2 grid gap-x-10 sm:grid-cols-2">{shown.map((n) => <NodeRow key={n.id} n={n} big />)}</div>
              {items.length > 8 && <button type="button" onClick={() => setMore((m) => { const n = new Set(m); if (n.has(discipline.id)) n.delete(discipline.id); else n.add(discipline.id); return n; })} className="mt-3 text-sm font-semibold text-primary hover:underline">{more.has(discipline.id) ? "Show fewer" : `Show all ${items.length}`}</button>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
