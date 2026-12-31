import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ExternalLink, GraduationCap, Search, TriangleAlert, X } from "lucide-react";
import { Asked, Glance, ReaderSwitch, Side, Words } from "@/components/health/HealthArticle";
import HealthShell, { More, Part, h2, wrap } from "@/components/health/HealthShell";
import { cardOf } from "@/health/drugLink.js";
import { useReader } from "@/health/reader";
import { addressOf } from "@/lib/hosts.js";
import type { PDrug } from "@/pharm/types";
import { MED_FACTS, describeMedicine, medicineFaq, medicineTitle } from "@/health/medFacts.js";
import { MEDICINES, bestLabel, knownDanger, labelParts, labelUrl, mentions } from "@/health/medicines.js";
import { QUESTIONS_CATEGORY, newsPath, useNews } from "@/lib/news";
import { cn } from "@/lib/utils";

type Medicine = (typeof MEDICINES)[number];
type Label = Record<string, unknown> & { set_id?: string; effective_time?: string };
const saved = new Map<string, Promise<Label | null>>();
/** The official US label of a medicine, asked for once. Null when there is none; an error when the service does not answer. */
function loadLabel(m: Medicine) {
  const have = saved.get(m.slug); if (have) return have;
  const got = fetch(labelUrl(m.us), { signal: AbortSignal.timeout(20000) }).then(async (r) => { if (r.status === 404) return null; if (!r.ok) throw new Error(String(r.status)); return bestLabel(await r.json(), m.us) as Label | null; });
  saved.set(m.slug, got); got.catch(() => saved.delete(m.slug));
  return got;
}

function PickMedicine({ chosen, add }: { chosen: Medicine[]; add: (m: Medicine) => void }) {
  const [q, setQ] = useState(""), t = q.trim().toLowerCase();
  const hits = t ? MEDICINES.filter((m) => !chosen.includes(m) && (m.name.toLowerCase().includes(t) || m.us.includes(t))).slice(0, 6) : [];
  return (
    <div className="relative min-w-0 flex-1 basis-72">
      <label className="flex h-11 items-center gap-3"><Search className="h-5 w-5 shrink-0 text-primary" aria-hidden /><span className="sr-only">Add a medicine</span><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) { add(hits[0]); setQ(""); } }} placeholder={chosen.length ? "Add another medicine" : "Type a medicine"} className="h-full min-w-0 flex-1 bg-transparent text-[1.0625rem] outline-none placeholder:text-foreground/50" /></label>
      {t && <ul className="absolute -left-3 right-0 top-full z-20 mt-2 overflow-hidden rounded-xl bg-popover py-2 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.35)]">{hits.map((m) => <li key={m.slug}><button type="button" onClick={() => { add(m); setQ(""); }} className="flex w-full items-baseline justify-between gap-5 px-5 py-2.5 text-left hover:bg-muted"><span className="text-[1.0625rem] font-bold">{m.name}</span><span className="truncate text-base text-muted-foreground">{m.use}</span></button></li>)}{!hits.length && <li className="px-5 py-3 text-base text-muted-foreground">Not in our list yet. Try the generic name printed on the packet.</li>}</ul>}
    </div>
  );
}

type Found = { a: Medicine; b: Medicine; danger: string; said: { text: string; from: string }[]; missing: string[]; failed: boolean };
/** Two or more medicines in one box, and under it what the official labels say about taking them together. */
function Checker({ first }: { first?: Medicine }) {
  const [chosen, setChosen] = useState<Medicine[]>(first ? [first] : []);
  const [found, setFound] = useState<Found[] | null>(null);
  useEffect(() => {
    setFound(null);
    if (chosen.length < 2) return;
    let on = true;
    const pairs = chosen.flatMap((a, i) => chosen.slice(i + 1).map((b) => [a, b] as const));
    void Promise.all(chosen.map((m) => loadLabel(m).then((label) => ({ m, label, failed: false }), () => ({ m, label: null, failed: true })))).then((labels) => {
      if (!on) return;
      const of = (m: Medicine) => labels.find((l) => l.m === m)!;
      setFound(pairs.map(([a, b]) => ({ a, b, danger: knownDanger(a, b), said: [...mentions(of(a).label, b).map((x) => ({ text: x.text, from: a.name })), ...mentions(of(b).label, a).map((x) => ({ text: x.text, from: b.name }))].slice(0, 4), missing: [a, b].filter((m) => !of(m).label && !of(m).failed).map((m) => m.name), failed: of(a).failed || of(b).failed })).sort((x, y) => Number(Boolean(y.danger)) - Number(Boolean(x.danger)) || y.said.length - x.said.length));
    });
    return () => { on = false; };
  }, [chosen]);
  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-primary/70 bg-background px-3.5 py-1.5">
        {chosen.map((m) => <span key={m.slug} className="inline-flex h-9 items-center gap-1 rounded-lg bg-primary pl-3.5 pr-1 text-base font-bold text-primary-foreground">{m.name}<button type="button" aria-label={`Remove ${m.name}`} onClick={() => setChosen((c) => c.filter((x) => x !== m))} className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-white/20"><X className="h-4 w-4" aria-hidden /></button></span>)}
        {chosen.length < 6 && <PickMedicine chosen={chosen} add={(m) => setChosen((c) => [...c, m])} />}
      </div>
      {chosen.length >= 2 && !found && <p className="mt-4 text-base text-foreground/65">Reading the labels{"\u2026"}</p>}
      <div aria-live="polite" className="space-y-3 pt-4 empty:hidden">{found?.map((f) => {
        const bad = Boolean(f.danger), some = f.said.length > 0;
        return (
          <article key={f.a.slug + f.b.slug} className={cn("rounded-xl px-5 py-5", bad ? "bg-[#a32620] text-white" : some ? "bg-[#8a5a00] text-white" : "bg-background")}>
            <p className={cn("text-[0.9375rem] font-semibold", bad || some ? "text-white/80" : "text-foreground/60")}>{f.a.name} + {f.b.name}</p>
            <h2 className="hx mt-0.5 text-[1.2rem] leading-tight">{bad ? "Do not take together unless a doctor who knows says so" : some ? "The label says to take care" : f.failed ? "We could not read the labels just now" : "Nothing found in the labels"}</h2>
            {bad && <p className="mt-2 text-base leading-relaxed">{f.danger}</p>}
            {some && <ul className="mt-3 space-y-3">{f.said.map((s) => <li key={s.text} className="text-base leading-relaxed text-white/95">{s.text}<span className="mt-0.5 block text-[0.875rem] text-white/70">Label of {s.from}</span></li>)}</ul>}
            {!bad && !some && <p className="mt-2 text-base leading-relaxed text-foreground/75">This does not prove that they are safe together. Ask a pharmacist, and mention herbs and medicines you buy without a prescription.</p>}
            {f.missing.length > 0 && <p className={cn("mt-3 text-[0.9375rem]", bad || some ? "text-white/75" : "text-foreground/60")}>No US label exists for: {f.missing.join(", ")}.</p>}
          </article>
        );
      })}</div>
      {found && <p className="mt-3 text-[0.9375rem] text-foreground/65">Never stop a prescribed medicine by yourself because of this page. Ask first.</p>}
    </div>
  );
}

type Facts = { kind: string; how: string; common: string[]; serious: string[]; know: string[]; mother: string; brands: string };
const factsOf = (m: Medicine) => (MED_FACTS as Record<string, Facts>)[m.slug];
/** The check of two or more together, and every medicine from A to Z. */
export default function Medicines() {
  const [q, setQ] = useState(""), [group, setGroup] = useState("");
  const groups = useMemo(() => [...new Set<string>(MEDICINES.map((m: Medicine) => String(m.group)))].sort(), []);
  const t = q.trim().toLowerCase(), list = MEDICINES.filter((m) => (!group || m.group === group) && (!t || `${m.name} ${m.us} ${m.use} ${factsOf(m).brands} ${factsOf(m).kind}`.toLowerCase().includes(t))).sort((a, b) => a.name.localeCompare(b.name));
  const letters = [...new Set<string>(list.map((m: Medicine) => String(m.name)[0].toUpperCase()))];
  return (
    <HealthShell path="/medicines" about="a medicine" title="Can I take these together?" lead="Add two or more medicines. You see what is dangerous together, and what the official label of each one says about the other." hero={<Checker />}>
      <Part id="list" title="Medicines A to Z" side={<label className="flex h-11 w-full items-center gap-2.5 rounded-lg border hx-line px-3.5 focus-within:border-primary sm:w-80"><Search className="h-4 w-4 shrink-0 text-foreground/60" aria-hidden /><span className="sr-only">Find a medicine</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, brand, or what it is for" className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" /></label>}>
        <div role="group" aria-label="Kind of medicine" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">{["", ...groups].map((g) => <button key={g} type="button" aria-pressed={g === group} onClick={() => setGroup(g)} className={cn("h-9 shrink-0 rounded-lg px-3.5 text-[0.9375rem] font-bold", g === group ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] hover:bg-foreground/[0.1]")}>{g || "All"}</button>)}</div>
        <div className="mt-6">{letters.map((l) => <section key={l} className="grid gap-x-6 border-t hx-line py-5 md:grid-cols-[3.5rem_1fr]"><h3 className="hx text-[1.5rem] leading-none text-primary">{l}</h3><ul className="mt-3 grid gap-x-10 gap-y-3.5 sm:grid-cols-2 md:mt-0 lg:grid-cols-3">{list.filter((m) => m.name[0].toUpperCase() === l).map((m) => <li key={m.slug}><Link to={`/medicines/${m.slug}`} className="group block"><span className="block font-bold leading-snug text-primary group-hover:underline">{m.name}</span><span className="block text-[0.9375rem] leading-snug text-foreground/65">{m.use}</span></Link></li>)}</ul></section>)}</div>
        {!list.length && <p className="text-base text-foreground/65">No medicine matches.</p>}
        <p className="mt-6 max-w-3xl text-[0.875rem] text-foreground/60">Label text comes from openFDA, the public data of the US Food and Drug Administration. Names and strengths differ from country to country.</p>
      </Part>
    </HealthShell>
  );
}

/** The card of the pharmacology library, shown on the same page. It is read only when a student asks for it. */
function ForStudents({ m, f }: { m: Medicine; f: Facts }) {
  const id = cardOf(m), [card, setCard] = useState<PDrug | null>(null);
  useEffect(() => { let on = true; setCard(null); if (id) void import("@/pharm").then((p) => { if (on) setCard(p.pdrugById(id) ?? null); }); return () => { on = false; }; }, [id]);
  const rows: [string, string | string[]][] = card ? [["Mechanism", card.mech], ["Adverse effects", card.ae], ["Avoid or take care", card.caution], ["Kidney, liver, pregnancy, children", card.special], ["Dose for teaching", card.dose]] : [["How it works", f.how], ["Serious effects", f.serious]];
  return (
    <section id="study" className="scroll-mt-32 rounded-2xl border-2 border-primary/60 px-5 py-6 sm:px-7">
      <h2 className={h2}>For students: {card ? card.name : m.name}</h2><p className="mt-1 text-base text-foreground/70">{card ? `${card.cls}. ${card.why}` : `${f.kind}.`}</p>
      <dl className="mt-4 divide-y divide-foreground/10">{rows.map(([k, v]) => <div key={k} className="grid gap-x-7 gap-y-1 py-3 text-base leading-relaxed sm:grid-cols-[11rem_1fr]"><dt className="font-bold text-primary">{k}</dt><dd>{Array.isArray(v) ? <ul className="list-disc space-y-0.5 pl-5">{v.map((x) => <li key={x}>{x}</li>)}</ul> : v}</dd></div>)}</dl>
      <div className="mt-4 flex flex-wrap gap-3"><a href={addressOf(id ? `/pharmacology/drug/${id}` : "/pharmacology?tab=practice")} className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 font-bold text-primary-foreground hover:bg-primary/90"><GraduationCap className="h-4 w-4" aria-hidden />{id ? "Test me on it" : "Practise pharmacology"}</a><a href={addressOf("/pharmacology?tab=conditions")} className="inline-flex h-11 items-center rounded-lg bg-foreground/[0.07] px-5 font-bold hover:bg-foreground/[0.12]">Drugs by condition</a></div>
      <p className="mt-3 text-[0.875rem] text-foreground/60">For study only. Follow your national guideline and hospital formulary.</p>
    </section>
  );
}

const HEADS: Record<string, string> = { "Used for": "What the label says it is for", "Do not take it if": "Who should not take it", "Side effects": "Side effects listed for health workers", "Pregnancy and breastfeeding": "Pregnancy, in the words of the label" };
export function MedicinePage() {
  const { slug = "" } = useParams();
  const m = MEDICINES.find((x) => x.slug === slug);
  const [label, setLabel] = useState<Label | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => { let on = true; setLabel(undefined); setFailed(false); if (m) loadLabel(m).then((l) => { if (on) setLabel(l); }, () => { if (on) { setFailed(true); setLabel(null); } }); return () => { on = false; }; }, [m]);
  const answers = useNews(600, QUESTIONS_CATEGORY), student = useReader() === "student";
  if (!m) return <HealthShell path="/medicines" title="Medicine not found"><div className={cn(wrap, "py-10")}><More to="/medicines">All medicines</More></div></HealthShell>;
  const f = factsOf(m), small = m.name[0].toLowerCase() + m.name.slice(1), used = new Set([`/medicines/${m.slug}`]), own = (answers ?? []).filter((n) => n.title.toLowerCase().includes(m.name.toLowerCase().split(" ")[0])).slice(0, 4), parts = label ? labelParts(label) : [];
  const clash = MEDICINES.filter((o) => knownDanger(m, o)), year = String(label?.effective_time ?? "").slice(0, 4), same = MEDICINES.filter((o) => o !== m && factsOf(o).kind === f.kind).slice(0, 6), others = MEDICINES.filter((o) => o !== m && o.group === m.group && !same.includes(o)).slice(0, same.length ? 5 : 8);
  // medicines that share the same danger stand in one row
  const dangers = [...new Set<string>(clash.map((o) => String(knownDanger(m, o))))].map((why) => ({ why, with: clash.filter((o) => knownDanger(m, o) === why) }));
  const tabs = [...(student ? [["study", "For students"]] : []), ["uses", "Uses"], ["side-effects", "Side effects"], ["warnings", "Before you take it"], ...(clash.length ? [["interactions", "Interactions"]] : []), ["pregnancy", "Pregnancy"], ["questions", "Common questions"], ["label", "Official label"]];
  const text = "mt-3 text-[1.0625rem] leading-[1.7] text-foreground/90", section = "scroll-mt-32";
  return (
    <HealthShell hero={<ReaderSwitch />} side={<Glance rows={[["Kind", f.kind], ["Brand names", f.brands || "Sold under its own name"], ["US name", m.us[0].toUpperCase() + m.us.slice(1)], ["Pregnancy", f.mother]]} />} path={`/medicines/${m.slug}`} about={m.name} here={m.name} crumb={{ to: "/medicines", label: "Medicines" }} meta={{ title: medicineTitle(m), description: describeMedicine(m) }} title={m.name} lead={`${m.use}. ${f.how}`}>
      <nav aria-label="On this page" className="sticky top-16 z-20 mt-2 border-b hx-line bg-background"><ul className={cn(wrap, "flex gap-6 overflow-x-auto [scrollbar-width:none]")}>{tabs.map(([id, l]) => <li key={id} className="shrink-0"><a href={`#${id}`} className="flex h-12 items-center text-[0.9375rem] font-bold text-foreground/75 hover:text-primary">{l}</a></li>)}</ul></nav>
      <div className={cn(wrap, "grid gap-x-16 gap-y-10 py-9 lg:grid-cols-[minmax(0,1fr)_18.5rem]")}>
        <div className="min-w-0 space-y-10">
          {student && <ForStudents m={m} f={f} />}
          <section id="uses" className={section}><h2 className={h2}>What is {small} used for?</h2><p className={text}><Words used={used}>{`${m.use}. ${f.how}`}</Words></p></section>
          <section id="side-effects" className={section}><h2 className={h2}>What are the side effects of {small}?</h2><div className="mt-4 grid gap-4 md:grid-cols-2"><div className="rounded-xl hx-soft px-5 py-4"><h3 className="font-bold">Common</h3><ul className="mt-2 list-disc space-y-1.5 pl-5 text-base marker:text-primary">{f.common.map((x) => <li key={x}><Words used={used}>{x}</Words></li>)}</ul></div><div className="rounded-xl bg-[#fbe4e1] px-5 py-4 text-[#6f1712] dark:bg-[#481a17] dark:text-[#fbd3cf]"><h3 className="flex items-center gap-2 font-bold"><TriangleAlert className="h-4 w-4" aria-hidden />Get help at once</h3><ul className="mt-2 list-disc space-y-1.5 pl-5 text-base">{f.serious.map((x) => <li key={x}>{x}</li>)}</ul></div></div></section>
          <section id="warnings" className={section}><h2 className={h2}>What should I know before I take {small}?</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-[1.0625rem] leading-relaxed marker:text-primary">{f.know.map((x) => <li key={x}><Words used={used}>{x}</Words></li>)}</ul></section>
          {clash.length > 0 && <section id="interactions" className={section}><h2 className={h2}>What should not be taken with {small}?</h2><div className="mt-4 overflow-hidden rounded-xl border hx-line">{dangers.map((d, i) => <div key={d.why} className={cn("grid gap-x-6 gap-y-1 px-5 py-3.5 text-base sm:grid-cols-[1fr_1.1fr]", i > 0 && "border-t hx-line")}><p className="font-bold leading-snug">{d.with.map((o, k) => <span key={o.slug}>{k > 0 && ", "}<Link to={`/medicines/${o.slug}`} className="text-primary hover:underline">{o.name}</Link></span>)}</p><p className="leading-snug">{d.why}</p></div>)}</div></section>}
          <section id="pregnancy" className={section}><h2 className={h2}>Can I take {small} in pregnancy or while breastfeeding?</h2><p className={text}>{f.mother}</p></section>
          <section id="questions" className={section}><h2 className={h2}>Common questions</h2><div className="mt-3"><Asked list={medicineFaq(m)} used={used} /></div>{own.length > 0 && <ul className="mt-4 space-y-2">{own.map((n) => <li key={n.id}><Link to={newsPath(n)} className="font-bold text-primary hover:underline">{n.title}</Link></li>)}</ul>}</section>
          <section id="label" className={section}><h2 className={h2}>What does the official label say?</h2>
            {label === undefined && <p className={text}>Reading the official label{"\u2026"}</p>}
            {parts.length > 0 && <><p className="mt-1.5 text-[0.9375rem] text-foreground/65">US label{year ? `, ${year}` : ""}, written for health workers. {label?.set_id && <a href={`https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${label.set_id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-primary hover:underline">Read the whole label<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>}</p><div className="mt-3 divide-y divide-foreground/10 border-y hx-line">{parts.map((p) => <details key={p.h}><summary className="cursor-pointer py-3 font-bold marker:text-primary">{HEADS[p.h] ?? p.h}</summary><p className="pb-4 text-base leading-relaxed text-foreground/85">{p.t}</p></details>)}</div></>}
            {label === null && <p className={text}>{failed ? "The label could not be loaded. Check your connection and open the page again." : "This medicine is not sold in the United States, so there is no US label. Read the leaflet in the packet and ask your pharmacist."}</p>}</section>
        </div>
        <aside className="space-y-9 lg:sticky lg:top-36 lg:self-start">
          <Side title="Check it with another"><p className="mb-3">Add what else you take.</p><Checker key={m.slug} first={m} /></Side>
          {same.length > 0 && <Side title="Same kind"><ul className="space-y-1.5">{same.map((o) => <li key={o.slug}><Link to={`/medicines/${o.slug}`} className="text-primary hover:underline">{o.name}</Link></li>)}</ul></Side>}
          <Side title={`More: ${m.group.toLowerCase()}`}><ul className="space-y-1.5">{others.map((o) => <li key={o.slug}><Link to={`/medicines/${o.slug}`} className="text-primary hover:underline">{o.name}</Link></li>)}</ul></Side>
          <p className="text-[0.875rem] leading-relaxed text-foreground/60">For information. Your doctor or pharmacist knows you and your other medicines. Never stop a prescribed medicine because of this page.</p>
        </aside>
      </div>
    </HealthShell>
  );
}
