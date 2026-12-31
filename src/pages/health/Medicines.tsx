import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { ExternalLink, Search, X } from "lucide-react";
import { ContactLine } from "@/components/health/ContactBox";
import { Asked, InShort, Notice, ReadMore, ReportFrame, Side, Words } from "@/components/health/HealthArticle";
import Latest from "@/components/health/Latest";
import HealthShell, { More, Part, h2, wrap } from "@/components/health/HealthShell";
import { cardOf } from "@/health/drugLink.js";
import { MED_FACTS, describeMedicine, medicineFaq, medicineTitle } from "@/health/medFacts.js";
import { MEDICINES, bestLabel, knownDanger, labelParts, labelUrl, mentions } from "@/health/medicines.js";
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
const HEADS: Record<string, string> = { "Used for": "What the label says it is for", "Do not take it if": "Who should not take it", "Side effects": "Side effects listed for health workers", "Pregnancy and breastfeeding": "Pregnancy, in the words of the label" };
export function MedicinePage() {
  const { slug = "" } = useParams();
  const m = MEDICINES.find((x) => x.slug === slug);
  const [label, setLabel] = useState<Label | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => { let on = true; setLabel(undefined); setFailed(false); if (m) loadLabel(m).then((l) => { if (on) setLabel(l); }, () => { if (on) { setFailed(true); setLabel(null); } }); return () => { on = false; }; }, [m]);
  if (!m) return <HealthShell path="/medicines" title="Medicine not found"><div className={cn(wrap, "py-10")}><More to="/medicines">All medicines</More></div></HealthShell>;
  const f = factsOf(m), small = m.name[0].toLowerCase() + m.name.slice(1), used = new Set([`/medicines/${m.slug}`]), parts = label ? labelParts(label) : [];
  const clash = MEDICINES.filter((o) => knownDanger(m, o)), year = String(label?.effective_time ?? "").slice(0, 4), same = MEDICINES.filter((o) => o !== m && factsOf(o).kind === f.kind).slice(0, 6), others = MEDICINES.filter((o) => o !== m && o.group === m.group && !same.includes(o)).slice(0, same.length ? 5 : 8);
  // medicines that share the same danger stand in one row
  const dangers = [...new Set<string>(clash.map((o) => String(knownDanger(m, o))))].map((why) => ({ why, with: clash.filter((o) => knownDanger(m, o) === why) }));
  const card = cardOf(m), P = ({ children }: { children: string }) => <p><Words used={used}>{children}</Words></p>, more = [...same, ...others].slice(0, 7);
  const parts2: { id: string; h: string; body: ReactNode }[] = [
    { id: "uses", h: `What is ${small} used for?`, body: <P>{`${m.use}. ${f.how}`}</P> },
    { id: "side-effects", h: `What are the side effects of ${small}?`, body: <><p>Common side effects are:</p><ul>{f.common.map((x) => <li key={x}><Words used={used}>{x}</Words></li>)}</ul><div className="mt-6 border-l-[3px] border-[#b3261e] pl-5"><p className="font-bold text-[#b3261e] dark:text-[#f8a9a1]">Get help at once for</p><ul className="mt-2">{f.serious.map((x) => <li key={x}>{x}</li>)}</ul></div></> },
    { id: "warnings", h: `What should I know before I take ${small}?`, body: <ul>{f.know.map((x) => <li key={x}><Words used={used}>{x}</Words></li>)}</ul> },
    ...(clash.length ? [{ id: "interactions", h: `What should not be taken with ${small}?`, body: <div className="news-table"><table><thead><tr><th>Medicine</th><th>Why</th></tr></thead><tbody>{dangers.map((d) => <tr key={d.why}><td className="font-bold">{d.with.map((o, k) => <span key={o.slug}>{k > 0 && ", "}<Link to={`/medicines/${o.slug}`} className="text-primary hover:underline">{o.name}</Link></span>)}</td><td>{d.why}</td></tr>)}</tbody></table></div> }] : []),
    { id: "check", h: "Can I take it with my other medicines?", body: <><p>Add what else you take.</p><div className="mt-4 text-base"><Checker key={m.slug} first={m} /></div></> },
    { id: "pregnancy", h: `Can I take ${small} in pregnancy or while breastfeeding?`, body: <p>{f.mother}</p> },
    { id: "questions", h: "Common questions", body: <Asked list={medicineFaq(m)} used={used} /> },
    { id: "label", h: "What does the official label say?", body: <>
      {label === undefined && <p>Reading the official label{"\u2026"}</p>}
      {parts.length > 0 && <><p className="text-base text-foreground/65">US label{year ? `, ${year}` : ""}, written for health workers. {label?.set_id && <a href={`https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${label.set_id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-primary hover:underline">Read the whole label<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>}</p><div className="mt-3 divide-y divide-foreground/10 border-y hx-line">{parts.map((p) => <details key={p.h}><summary className="cursor-pointer py-3 text-[1.0625rem] font-bold marker:text-primary">{HEADS[p.h] ?? p.h}</summary><p className="pb-4 text-base leading-relaxed text-foreground/85">{p.t}</p></details>)}</div></>}
      {label === null && <p>{failed ? "The label could not be loaded. Check your connection and open the page again." : "This medicine is not sold in the United States, so there is no US label. Read the leaflet in the packet and ask your pharmacist."}</p>}</> },
  ];
  const middle = Math.ceil(parts2.length / 2) - 1;
  return (
    <ReportFrame path={`/medicines/${m.slug}`} crumb={{ to: "/medicines", label: "Medicines" }} title={m.name} lead={`${m.use}. ${f.how}`} meta={{ title: medicineTitle(m), description: describeMedicine(m) }} words={600} heads={parts2} about={m.name}
      side={more.length > 0 && <Side title="Similar medicines"><ul className="space-y-2">{more.map((o) => <li key={o.slug}><Link to={`/medicines/${o.slug}`} className="leading-snug hover:text-primary hover:underline">{o.name}</Link></li>)}</ul></Side>}
      foot={<Latest names={[m.name]} about={small} />}>
      <InShort items={[`Kind: ${f.kind}.`, f.brands ? `Brand names: ${f.brands}.` : "", m.us !== m.name.toLowerCase() ? `US name: ${m.us}.` : "", `Pregnancy: ${f.mother}`].filter(Boolean).map((x) => x.replace(/\.\.$/, "."))} />
      <div className="news-body">{parts2.map((s, i) => <Fragment key={s.id}><section id={s.id} className="scroll-mt-24"><h2 className={i ? undefined : "!mt-0"}>{s.h}</h2>{s.body}</section>{i === middle && <ContactLine about={m.name} />}</Fragment>)}</div>
      {card && <ReadMore to={`/pharmacology/drug/${card}`} name={small} text="The drug card on OmpathStudy: how it works, who should not take it, and practice questions" />}
      <Notice sources={[]} />
      <p className="mt-4 text-base text-muted-foreground">Never stop a prescribed medicine because of this page.</p>
    </ReportFrame>
  );
}
