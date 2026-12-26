import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, Eye, EyeOff, FileText, Printer, RotateCcw, Stethoscope } from "lucide-react";
import { ALL_CASES } from "@/clinical";
import { MUST_KNOWS, unitById, type MkUnit } from "@/data/mustKnows";
import { IMED_DISEASE_THEORY } from "@/data/imedDiseaseTheory";
import { YEAR4_ROTATION_THEORY } from "@/data/year4RotationTheory";
import { hashId, resetKnown, setKnown, toggleKnown, useKnown } from "@/lib/mustKnowStore";
import { updateMetaTags } from "@/lib/seo";
import PageBand from "@/components/PageBand";
import UnitPhotoTile from "@/components/UnitPhotoTile";
import { photosOnce } from "@/components/UnitTile";

interface Item { id: string; text: string; q?: string; caseId?: string }
interface Sec { title: string; items: Item[]; fromCase?: boolean }

/** Curated sections plus the must-knows of every simulator case in the matching rotation. */
function buildUnit(u: MkUnit): Sec[] {
  const curated: Sec[] = u.sections.map((s) => ({ title: s.title, items: s.items.map((m) => { const [text, q] = typeof m === "string" ? [m, undefined] : m; return { id: `${u.id}:${hashId(text)}`, text, q }; }) }));
  const cases = u.rotation ? ALL_CASES.filter((c) => c.rotation === u.rotation) : [];
  const fromCases: Sec[] = cases.map((c) => ({ title: c.title, fromCase: true, items: c.mustKnow.map((text) => ({ id: `${u.id}:${hashId(text)}`, text, q: c.revise, caseId: c.id })) }));
  return [...curated, ...fromCases];
}
const count = (secs: Sec[]) => secs.reduce((n, s) => n + s.items.length, 0);

// ------------------------------------------------------------------ hub
function Hub() {
  const known = useKnown();
  const rows = useMemo(() => MUST_KNOWS.map((u) => { const secs = buildUnit(u); const ids = secs.flatMap((s) => s.items.map((i) => i.id)); return { u, total: new Set(ids).size, done: new Set(ids.filter((i) => known[i])).size }; }), [known]);
  const total = rows.reduce((s, r) => s + r.total, 0); const done = rows.reduce((s, r) => s + r.done, 0);
  const photos = photosOnce(rows.map((r) => r.u.name));
  return (
    <main>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Year 4", to: "/year/4" }, { label: "Must-knows" }]}
        title="Must-knows for every unit"
        lead="The facts a consultant expects you to say without thinking. Tick what you know, hide the text to test yourself, or print a unit."
        aside={<div className="w-full sm:w-72"><p className="flex justify-between text-sm"><span className="font-semibold">{done} known</span><span className="text-white/75">{total} in all</span></p><div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[hsl(var(--highlight))]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div></div>}
      />
      <div className="mx-auto max-w-6xl px-5 py-8 sm:py-10">
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{rows.map(({ u, total: t, done: d }) => <li key={u.id}><UnitPhotoTile name={u.name} photo={photos.get(u.name)} detail={d ? `${d} of ${t} known` : `${t} facts`} to={`/must-knows/${u.id}`} /></li>)}</ul>
        <p className="mt-8 text-[15px] text-muted-foreground">Drugs are in <Link to="/pharmacology" className="font-semibold text-primary hover:underline">Pharmacology</Link>. To use these facts on patients, open the <Link to="/clinical" className="font-semibold text-primary hover:underline">clinical cases</Link>.</p>
      </div>
    </main>
  );
}

// ------------------------------------------------------------------ one unit
function Unit({ unit }: { unit: MkUnit }) {
  const known = useKnown();
  const secs = useMemo(() => buildUnit(unit), [unit]);
  const [filter, setFilter] = useState<"all" | "todo" | "done">("all");
  const [q, setQ] = useState("");
  const [recall, setRecall] = useState(false);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const ids = useMemo(() => Array.from(new Set(secs.flatMap((s) => s.items.map((i) => i.id)))), [secs]);
  const done = ids.filter((i) => known[i]).length;
  useEffect(() => { updateMetaTags({ title: `${unit.name} must-knows | Year 4 | Ompath Study`, description: unit.blurb }); window.scrollTo({ top: 0 }); }, [unit]);
  const visible = (i: Item) => (filter === "all" || (filter === "done") === Boolean(known[i.id])) && (!q || i.text.toLowerCase().includes(q.toLowerCase()));

  const theory = unit.rotation === "medicine" ? IMED_DISEASE_THEORY.map((d) => ({ id: d.id, system: d.system, name: d.name, definition: d.definition, viva: d.viva, parts: [["Causes and risk factors", d.causes], ["How it happens", [d.mechanism]], ["Clinical features", d.presentation], ["Investigations", d.investigations], ["Management", d.management], ["Complications", d.complications]] as [string, string[]][] }))
    : YEAR4_ROTATION_THEORY.filter((d) => d.rotation === unit.rotation).map((d) => ({ id: d.id, system: d.system, name: d.name, definition: d.definition, viva: d.viva, parts: [["How it happens", d.core], ["Clinical features", d.clinical], ["Investigations", d.investigations], ["Management", d.management], ["Complications", d.complications]] as [string, string[]][] }));
  const action = "inline-flex items-center gap-1.5 font-semibold text-primary hover:underline";
  return (
    <main>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Must-knows", to: "/must-knows" }, { label: unit.name }]}
        title={unit.name} lead={unit.blurb}
        search={{ value: q, onChange: setQ, placeholder: "Find a must-know" }}
        aside={<div className="w-full sm:w-72"><p className="flex justify-between text-sm"><span className="font-semibold">{done} of {ids.length} known</span><span className="text-white/75">{ids.length ? Math.round((done / ids.length) * 100) : 0}%</span></p><div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[hsl(var(--highlight))]" style={{ width: `${ids.length ? (done / ids.length) * 100 : 0}%` }} /></div></div>}
      />
      <div className="mx-auto max-w-6xl space-y-8 px-5 py-6 sm:py-8">
        <div className="no-print flex flex-wrap items-center gap-x-6 gap-y-3 text-[15px]">
          <div className="flex rounded-full bg-muted p-1 text-sm" role="group" aria-label="Show">{(["all", "todo", "done"] as const).map((f) => <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f} className={`rounded-full px-3.5 py-1.5 font-semibold ${filter === f ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>{f === "all" ? "All" : f === "todo" ? "To learn" : "Known"}</button>)}</div>
          <button type="button" onClick={() => { setRecall((r) => !r); setShown({}); }} aria-pressed={recall} className={action}>{recall ? <Eye className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />} {recall ? "Show the facts" : "Hide and test me"}</button>
          {unit.rotation && <Link to={`/clinical?rot=${unit.rotation}`} className={action}><Stethoscope className="h-4 w-4" aria-hidden /> Practise on cases</Link>}
          {unit.id === "clinical-pharmacology" && <Link to="/pharmacology" className={action}><ArrowRight className="h-4 w-4" aria-hidden /> Drug library</Link>}
          <Link to="/course-outlines/year-4" className={action}><FileText className="h-4 w-4" aria-hidden /> Course outline</Link>
          <button type="button" onClick={() => window.print()} className={action}><Printer className="h-4 w-4" aria-hidden /> Print</button>
        </div>
        {recall && <p className="no-print text-[15px] text-muted-foreground">Say each one out loud, tap to check, then tick it if you were right.</p>}

        {secs.map((s) => {
          const list = s.items.filter(visible);
          if (!list.length) return null;
          const sid = s.items.map((i) => i.id);
          const allDone = sid.every((i) => known[i]);
          return (
            <section key={s.title} className="break-inside-avoid">
              <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
                <h2 className="min-w-0 font-serif text-xl font-bold text-foreground">{s.title}{s.fromCase && <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">patient case</span>}</h2>
                <button type="button" onClick={() => setKnown(sid, !allDone)} className="no-print shrink-0 text-sm font-semibold text-primary hover:underline">{allDone ? "Untick all" : "Tick all"}</button>
              </div>
              <ul className="grid gap-x-10 md:grid-cols-2">
                {list.map((it) => {
                  const on = Boolean(known[it.id]); const hidden = recall && !shown[it.id] && !on;
                  return (
                    <li key={it.id} className="flex items-start gap-3 border-b border-border py-3">
                      <button type="button" onClick={() => toggleKnown(it.id)} aria-pressed={on} aria-label={on ? "Mark as not known" : "Mark as known"} className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 ${on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40"}`}>{on && <Check className="h-3.5 w-3.5" />}</button>
                      <div className="min-w-0 flex-1">
                        {hidden ? <button type="button" onClick={() => setShown((x) => ({ ...x, [it.id]: true }))} className="w-full rounded-lg bg-muted px-3 py-2.5 text-left text-sm text-muted-foreground">Say it, then tap to check</button> : <p className="text-[15px] leading-relaxed text-foreground">{it.text}</p>}
                        {!hidden && (it.q || it.caseId) && (
                          <p className="no-print mt-1 flex flex-wrap gap-x-4 text-[13px] font-semibold">
                            {it.q && <Link to={`/search?q=${encodeURIComponent(it.q)}`} className="text-primary hover:underline">Open the notes</Link>}
                            {it.caseId && <Link to={`/clinical/case/${it.caseId}?mode=full`} className="text-primary hover:underline">Practise this case</Link>}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        {filter === "all" && !q && theory.length > 0 && (
          <section>
            <h2 className="font-serif text-2xl font-bold">Condition by condition</h2>
            <div className="mt-2 border-t border-border">{theory.map((d) => (
              <details key={d.id} className="group border-b border-border">
                <summary className="flex cursor-pointer list-none items-center gap-4 py-3.5 [&::-webkit-details-marker]:hidden"><span className="min-w-0 flex-1"><span className="block font-semibold group-hover:text-primary">{d.name}</span><span className="block text-sm text-muted-foreground">{d.system}</span></span><ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden /></summary>
                <div className="pb-6 text-[15px] leading-relaxed">
                  <p className="max-w-3xl">{d.definition}</p>
                  <div className="mt-4 grid gap-x-10 gap-y-5 md:grid-cols-2">{d.parts.map(([name, items]) => <div key={name}><h3 className="font-bold">{name}</h3>{items.length === 1 ? <p className="mt-1">{items[0]}</p> : <ul className="mt-1 list-disc space-y-1 pl-5 marker:text-primary">{items.map((x) => <li key={x}>{x}</li>)}</ul>}</div>)}</div>
                  <p className="mt-5 border-l-4 border-[hsl(var(--highlight))] pl-4"><b>For the viva:</b> {d.viva}</p>
                </div>
              </details>
            ))}</div>
          </section>
        )}

        {secs.every((s) => s.items.filter(visible).length === 0) && <p className="py-6 text-center text-muted-foreground">{filter === "done" ? "Nothing ticked yet." : filter === "todo" ? "Everything here is ticked. Well done!" : "Nothing matches that search."}</p>}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 pt-2">
          <button type="button" onClick={() => { if (window.confirm(`Clear all ticks for ${unit.name}?`)) resetKnown(`${unit.id}:`); }} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><RotateCcw className="h-3 w-3" /> Clear ticks for this unit</button>
          <Link to="/must-knows" className="text-sm font-semibold text-primary hover:underline">All units</Link>
        </div>
      </div>
    </main>
  );
}

export default function MustKnows() {
  const { unit } = useParams();
  useEffect(() => { if (!unit) updateMetaTags({ title: "Must-knows for every Year 4 unit | Ompath Study", description: "The facts a consultant expects you to say without thinking: Internal Medicine, Surgery, Obstetrics & Gynaecology, Paediatrics, Psychiatry, Clinical Pharmacology and Radiology." }); }, [unit]);
  if (!unit) return <Hub />;
  const u = unitById(unit);
  if (!u) return <Navigate to="/must-knows" replace />;
  return <Unit key={u.id} unit={u} />;
}
