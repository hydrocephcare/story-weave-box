import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, ExternalLink, Search, X } from "lucide-react";
import HealthShell, { More, Part, solid, wrap } from "@/components/health/HealthShell";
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
      <label className="flex h-14 items-center gap-4"><Search className="h-6 w-6 shrink-0 text-primary" aria-hidden /><span className="sr-only">Add a medicine</span><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) { add(hits[0]); setQ(""); } }} placeholder={chosen.length ? "Add another medicine" : "Type a medicine"} className="h-full min-w-0 flex-1 bg-transparent text-xl outline-none placeholder:text-foreground/50 sm:text-2xl" /></label>
      {t && <ul className="absolute -left-4 right-0 top-full z-20 mt-5 overflow-hidden rounded-[2rem] bg-popover py-3 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.35)]">{hits.map((m) => <li key={m.slug}><button type="button" onClick={() => { add(m); setQ(""); }} className="flex w-full items-baseline justify-between gap-5 px-8 py-3.5 text-left hover:bg-muted"><span className="text-xl font-bold">{m.name}</span><span className="truncate text-base text-muted-foreground">{m.use}</span></button></li>)}{!hits.length && <li className="px-8 py-4 text-lg text-muted-foreground">Not in our list yet. Try the generic name printed on the packet.</li>}</ul>}
    </div>
  );
}

type Found = { a: Medicine; b: Medicine; danger: string; said: { text: string; from: string }[]; missing: string[]; failed: boolean };
/** Two or more medicines in one box, and under it what the official labels say about taking them together. */
function Checker() {
  const [chosen, setChosen] = useState<Medicine[]>([]);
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
      <div className="flex min-h-[5.5rem] flex-wrap items-center gap-2.5 rounded-[2.75rem] bg-background px-7 py-4 shadow-[0_24px_60px_-24px_rgb(6_40_38/0.35)]">
        {chosen.map((m) => <span key={m.slug} className="inline-flex h-12 items-center gap-1 rounded-full bg-primary pl-6 pr-1.5 text-lg font-bold text-primary-foreground">{m.name}<button type="button" aria-label={`Remove ${m.name}`} onClick={() => setChosen((c) => c.filter((x) => x !== m))} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/20"><X className="h-4 w-4" aria-hidden /></button></span>)}
        {chosen.length < 6 && <PickMedicine chosen={chosen} add={(m) => setChosen((c) => [...c, m])} />}
      </div>
      {chosen.length >= 2 && !found && <p className="mt-8 text-xl text-foreground/65">Reading the labels{"\u2026"}</p>}
      <div aria-live="polite" className="space-y-5 pt-6 empty:hidden">{found?.map((f) => {
        const bad = Boolean(f.danger), some = f.said.length > 0;
        return (
          <article key={f.a.slug + f.b.slug} className={cn("rounded-[2rem] px-7 py-9 sm:px-12 sm:py-11", bad ? "bg-[#a32620] text-white" : some ? "bg-[#8a5a00] text-white" : "bg-background")}>
            <p className={cn("text-lg font-semibold", bad || some ? "text-white/80" : "text-foreground/60")}>{f.a.name} + {f.b.name}</p>
            <h2 className="hx mt-2 text-[1.9rem] leading-tight sm:text-[2.5rem]">{bad ? "Do not take together unless a doctor who knows says so" : some ? "The label says to take care" : f.failed ? "We could not read the labels just now" : "Nothing found in the labels"}</h2>
            {bad && <p className="mt-4 text-xl leading-relaxed">{f.danger}</p>}
            {some && <ul className="mt-6 space-y-5">{f.said.map((s) => <li key={s.text} className="text-lg leading-relaxed text-white/95">{s.text}<span className="mt-1 block text-base text-white/70">Label of {s.from}</span></li>)}</ul>}
            {!bad && !some && <p className="mt-4 text-xl leading-relaxed text-foreground/75">This does not prove that they are safe together. Ask a pharmacist, and mention herbs and medicines you buy without a prescription.</p>}
            {f.missing.length > 0 && <p className={cn("mt-4 text-base", bad || some ? "text-white/75" : "text-foreground/60")}>No US label exists for: {f.missing.join(", ")}.</p>}
          </article>
        );
      })}</div>
      {found && <p className="mt-6 text-lg text-foreground/65">Never stop a prescribed medicine by yourself because of this page. Ask first.</p>}
    </div>
  );
}

/** The check of two or more together, and every medicine from A to Z. */
export default function Medicines() {
  const [q, setQ] = useState(""), [group, setGroup] = useState("");
  const groups = useMemo(() => [...new Set<string>(MEDICINES.map((m: Medicine) => String(m.group)))].sort(), []);
  const t = q.trim().toLowerCase(), list = MEDICINES.filter((m) => (!group || m.group === group) && (!t || `${m.name} ${m.us} ${m.use}`.toLowerCase().includes(t))).sort((a, b) => a.name.localeCompare(b.name));
  const letters = [...new Set<string>(list.map((m: Medicine) => String(m.name)[0].toUpperCase()))];
  return (
    <HealthShell path="/medicines" about="a medicine" title="Can I take these together?" lead="Add two or more medicines. We look for each one in the official label of the other." hero={<Checker />}>
      <Part id="list" title="Medicines A to Z" side={<label className="flex h-14 w-full items-center gap-3 rounded-full bg-foreground/[0.06] px-6 focus-within:ring-2 focus-within:ring-primary sm:w-96"><Search className="h-5 w-5 shrink-0 text-foreground/60" aria-hidden /><span className="sr-only">Find a medicine</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, or what it is for" className="h-full min-w-0 flex-1 bg-transparent text-lg outline-none" /></label>}>
        <div role="group" aria-label="Kind of medicine" className="-mx-6 flex gap-2 overflow-x-auto px-6 pb-3 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">{["", ...groups].map((g) => <button key={g} type="button" aria-pressed={g === group} onClick={() => setGroup(g)} className={cn("h-11 shrink-0 rounded-full px-5 text-base font-bold", g === group ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] hover:bg-foreground/[0.1]")}>{g || "All"}</button>)}</div>
        <div className="mt-12">{letters.map((l) => <section key={l} className="grid gap-x-10 border-t hx-line py-9 md:grid-cols-[7rem_1fr]"><h3 className="hx text-[2.5rem] leading-none text-primary">{l}</h3><ul className="mt-5 grid gap-x-12 gap-y-7 sm:grid-cols-2 md:mt-0 lg:grid-cols-3">{list.filter((m) => m.name[0].toUpperCase() === l).map((m) => <li key={m.slug}><Link to={`/medicines/${m.slug}`} className="group block"><span className="block text-xl font-bold leading-snug group-hover:text-primary">{m.name}</span><span className="mt-1 block text-lg leading-snug text-foreground/60">{m.use}</span></Link></li>)}</ul></section>)}</div>
        {!list.length && <p className="text-xl text-foreground/65">No medicine matches.</p>}
        <p className="mt-10 max-w-3xl text-base text-foreground/55">Label text comes from openFDA, the public data of the US Food and Drug Administration. Names and strengths differ from country to country.</p>
      </Part>
    </HealthShell>
  );
}

const HEADS: Record<string, string> = { "Do not take it if": "Who should not take it" };
const anchor = (h: string) => h.toLowerCase().replace(/[^a-z]+/g, "-");
export function MedicinePage() {
  const { slug = "" } = useParams();
  const m = MEDICINES.find((x) => x.slug === slug);
  const [label, setLabel] = useState<Label | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => { let on = true; setLabel(undefined); setFailed(false); if (m) loadLabel(m).then((l) => { if (on) setLabel(l); }, () => { if (on) { setFailed(true); setLabel(null); } }); return () => { on = false; }; }, [m]);
  const answers = useNews(600, QUESTIONS_CATEGORY);
  if (!m) return <HealthShell path="/medicines" title="Medicine not found"><div className={cn(wrap, "py-16")}><More to="/medicines">All medicines</More></div></HealthShell>;
  const own = (answers ?? []).filter((n) => n.title.toLowerCase().includes(m.name.toLowerCase().split(" ")[0])).slice(0, 4), parts = label ? labelParts(label) : [];
  const clash = MEDICINES.filter((o) => knownDanger(m, o)), year = String(label?.effective_time ?? "").slice(0, 4), head = "hx text-[2rem] leading-tight sm:text-[2.6rem]";
  const jumps = [...(clash.length ? [["danger", "Dangerous with"]] : []), ...parts.map((p) => [anchor(p.h), HEADS[p.h] ?? p.h]), ...(own.length ? [["answers", "Common questions"]] : [])];
  return (
    <HealthShell path={`/medicines/${m.slug}`} about={m.name} crumb={{ to: "/medicines", label: "Medicines" }} meta={{ title: `${m.name}: Uses, Warnings and Interactions | OmpathStudy`, description: `${m.name}: used for ${m.use.toLowerCase()}. Warnings, side effects, pregnancy, and the medicines it should not be taken with.` }} title={m.name} lead={`Used for: ${m.use.toLowerCase()}.${m.us !== m.name.toLowerCase() ? ` On US labels: ${m.us}.` : ""}`}>
      <div className={cn(wrap, "grid gap-x-20 gap-y-12 py-14 sm:py-24 lg:grid-cols-[17rem_1fr]")}>
        <aside className="lg:sticky lg:top-28 lg:self-start">{jumps.length > 1 && <nav aria-label="On this page" className="hidden lg:block"><ul className="space-y-1 border-l-2 hx-line">{jumps.map(([id, l]) => <li key={id}><a href={`#${id}`} className="block py-2 pl-5 text-lg text-foreground/70 hover:text-primary">{l}</a></li>)}</ul></nav>}<Link to="/medicines" className={cn(solid, "w-full lg:mt-9")}>Check with another</Link></aside>
        <div className="max-w-3xl space-y-16">
          {clash.length > 0 && <section id="danger" className="scroll-mt-28 rounded-[2rem] bg-[#a32620] px-7 py-10 text-white sm:px-12"><h2 className={head}>Dangerous with</h2><ul className="mt-7 space-y-6">{clash.map((o) => <li key={o.slug}><Link to={`/medicines/${o.slug}`} className="text-xl font-bold underline decoration-white/40 underline-offset-4 hover:decoration-white">{o.name}</Link><p className="mt-1 text-lg leading-relaxed text-white/90">{knownDanger(m, o)}</p></li>)}</ul></section>}
          {label === undefined && <p className="text-xl text-foreground/65">Reading the official label{"\u2026"}</p>}
          {parts.map((p) => <section key={p.h} id={anchor(p.h)} className="scroll-mt-28"><h2 className={head}>{HEADS[p.h] ?? p.h}</h2><p className="mt-5 text-xl leading-[1.7] text-foreground/85">{p.t}</p></section>)}
          {parts.length > 0 && <p className="text-lg text-foreground/60">From the official US label{year ? `, ${year}` : ""}. It is written for health workers. {label?.set_id && <a href={`https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${label.set_id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-bold text-primary">Read the whole label<ExternalLink className="h-4 w-4" aria-hidden /></a>}</p>}
          {label === null && <p className="text-xl leading-relaxed">{failed ? "The label could not be loaded. Check your connection and open the page again." : "This medicine is not sold in the United States, so there is no US label. Read the leaflet in the packet and ask your pharmacist."}</p>}
          {own.length > 0 && <section id="answers" className="scroll-mt-28"><h2 className={head}>Common questions</h2><ul className="mt-5">{own.map((n) => <li key={n.id} className="border-b hx-line"><Link to={newsPath(n)} className="flex items-center justify-between gap-5 py-6 text-xl font-bold hover:text-primary">{n.title}<ArrowRight className="h-5 w-5 shrink-0 text-primary" aria-hidden /></Link></li>)}</ul></section>}
        </div>
      </div>
    </HealthShell>
  );
}
