import ClinicalBand from "@/components/clinical/ClinicalBand";
import { useState } from "react";
import { Helmet } from "react-helmet-async";
import STATIONS from "@/data/osceStations.json";

type Station = { n: number; title: string; tag: string; case: string; fig: string; qs: { q: string; a: string[] }[]; note?: string };
const fmt = (s: string) => s.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((p, i) => p.startsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : p.startsWith("*") && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em> : p);

/** Internal Medicine OSCE photograph and imaging stations: the case and picture first, then each question with its model answer behind a button. */
export default function OsceStations() {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const flip = (k: string) => setOpen((p) => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  return (
    <div>
      <Helmet>
        <title>Internal Medicine OSCE Stations with Photos and Model Answers | Ompath Study</title>
        <meta name="description" content="Seven Internal Medicine OSCE photograph and imaging stations for MBChB finals: Winterbottom's sign, pleural effusion, caput medusae, clubbing, nephritic urine, pitting oedema and ring-enhancing lesion, each with model answers." />
        <link rel="canonical" href="https://www.ompathstudy.com/clinical/osce-stations" />
      </Helmet>
      <ClinicalBand here="/clinical/osce-stations" title="Internal Medicine OSCE stations" lead={`Seven photograph and imaging stations, ${(STATIONS as Station[]).reduce((n, s) => n + s.qs.length, 0)} questions in all. Read the case, study the picture, then open each model answer.`} />
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-5 pt-6 text-sm">
        {(STATIONS as Station[]).map((s) => <a key={s.n} href={`#station-${s.n}`} className="rounded-full border border-border px-3.5 py-1.5 font-semibold hover:border-primary hover:text-primary">{s.n}. {s.title}</a>)}
        <span className="flex gap-4 font-bold sm:ml-auto"><button type="button" onClick={() => setOpen(new Set((STATIONS as Station[]).flatMap((s) => s.qs.map((_, i) => `${s.n}-${i}`))))} className="text-primary hover:underline">Show all answers</button><button type="button" onClick={() => setOpen(new Set())} className="text-muted-foreground hover:underline">Hide all</button></span>
      </div>
      <main className="mx-auto max-w-6xl px-5 pb-16 [&>section]:max-w-3xl">
      {(STATIONS as Station[]).map((s) => (
        <section key={s.n} id={`station-${s.n}`} className="mt-10 scroll-mt-20 border-t border-border pt-8">
          <p className="text-sm font-semibold text-primary">Station {s.n}</p>
          <h2 className="font-serif text-2xl font-bold">{s.title}</h2>
          <p className="text-sm font-semibold text-muted-foreground">{s.tag}</p>
          <p className="mt-4 rounded-r-lg border-l-4 border-primary bg-muted/60 p-4 text-[16.5px] italic leading-relaxed text-foreground">{s.case}</p>
          <figure className="mt-4 text-center"><img src={`/osce/station-${s.n}.jpg`} alt={s.fig} loading="lazy" className="mx-auto max-h-[28rem] w-auto max-w-full rounded-xl border border-border shadow-sm" /><figcaption className="mt-1 text-xs text-muted-foreground">Fig {s.n}. {s.fig}</figcaption></figure>
          {s.qs.map((q, i) => { const k = `${s.n}-${i}`; return (
            <div key={k} className="mt-5">
              <p className="flex gap-3 text-[17px] font-semibold leading-snug"><span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span><span>{q.q}</span></p>
              <button type="button" onClick={() => flip(k)} aria-expanded={open.has(k)} className="ml-10 mt-2 text-sm font-bold text-primary hover:underline">{open.has(k) ? "Hide model answer" : "Show model answer"}</button>
              {open.has(k) && <ul className="ml-10 mt-2 list-disc space-y-1.5 rounded-xl border border-border bg-card py-4 pl-8 pr-4 text-[15.5px] leading-relaxed ">{q.a.map((x, j) => <li key={j}>{fmt(x)}</li>)}</ul>}
            </div>); })}
          {s.note && <p className="mt-4 rounded-md border-l-4 border-primary bg-muted/60 p-3 text-sm"><strong>Examiner note:</strong> {s.note}</p>}
        </section>
      ))}
      </main>
    </div>
  );
}
