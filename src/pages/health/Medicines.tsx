import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronRight, ExternalLink, Search, X } from "lucide-react";
import HealthShell, { H2 } from "@/components/health/HealthShell";
import { MEDICINES, bestLabel, knownDanger, labelParts, labelUrl, mentions } from "@/health/medicines.js";
import { useSay } from "@/health/lang";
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
  const say = useSay();
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const hits = t ? MEDICINES.filter((m) => !chosen.includes(m) && (m.name.toLowerCase().includes(t) || m.us.includes(t))).slice(0, 7) : [];
  return (
    <div className="relative max-w-xl">
      <label className="flex h-14 items-center gap-3 rounded-full border border-border bg-card px-5 focus-within:border-primary"><Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden /><span className="sr-only">{say(["Add a medicine", "Ongeza dawa"])}</span><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) { add(hits[0]); setQ(""); } }} placeholder={say(["Type a medicine, for example warfarin", "Andika dawa, kwa mfano warfarin"])} className="h-full min-w-0 flex-1 bg-transparent text-lg outline-none" /></label>
      {t && <ul className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-border bg-card shadow-xl">{hits.map((m) => <li key={m.slug}><button type="button" onClick={() => { add(m); setQ(""); }} className="flex w-full items-baseline justify-between gap-4 px-5 py-3 text-left hover:bg-muted"><span className="text-lg font-bold">{m.name}</span><span className="truncate text-base text-muted-foreground">{m.use}</span></button></li>)}{!hits.length && <li className="px-5 py-4 text-base text-muted-foreground">{say(["Not in our list yet. Try the generic name printed on the packet.", "Haipo kwenye orodha yetu. Jaribu jina halisi lililoandikwa kwenye pakiti."])}</li>}</ul>}
    </div>
  );
}

type Found = { a: Medicine; b: Medicine; danger: string; said: { text: string; from: string }[]; missing: string[]; failed: boolean };
function Checker() {
  const say = useSay();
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
    <section aria-labelledby="check">
      <h2 id="check" className="font-serif text-[1.65rem] font-bold leading-tight sm:text-[2rem]">{say(["Can I take these together?", "Je, naweza kutumia hizi pamoja?"])}</h2>
      <p className="mb-4 mt-2 max-w-3xl text-[1.0625rem] text-foreground/80">{say(["Add two or more medicines. We look for each one in the official label of the other.", "Ongeza dawa mbili au zaidi. Tunatafuta kila moja kwenye maelezo rasmi ya nyingine."])}</p>
      {chosen.length < 6 && <PickMedicine chosen={chosen} add={(m) => setChosen((c) => [...c, m])} />}
      {chosen.length > 0 && <ul className="mt-4 flex flex-wrap gap-2.5">{chosen.map((m) => <li key={m.slug} className="inline-flex h-11 items-center gap-1 rounded-full bg-[hsl(var(--ink))] pl-5 pr-1.5 text-base font-bold text-white">{m.name}<button type="button" aria-label={`${say(["Remove", "Ondoa"])} ${m.name}`} onClick={() => setChosen((c) => c.filter((x) => x !== m))} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15"><X className="h-4 w-4" aria-hidden /></button></li>)}</ul>}
      {chosen.length >= 2 && !found && <p className="mt-6 text-lg text-muted-foreground">{say(["Reading the labels\u2026", "Inasoma maelezo\u2026"])}</p>}
      <div aria-live="polite">{found?.map((f) => {
        const bad = Boolean(f.danger), some = f.said.length > 0;
        return (
          <article key={f.a.slug + f.b.slug} className={cn("mt-6 rounded-2xl px-5 py-6 sm:px-7", bad ? "bg-[#8f1d1d] text-white" : some ? "bg-[#8a5a00] text-white" : "bg-muted")}>
            <p className={cn("text-base font-bold", bad || some ? "text-white/80" : "text-muted-foreground")}>{f.a.name} + {f.b.name}</p>
            <h3 className="mt-1 font-serif text-2xl font-bold">{bad ? say(["Do not take together unless a doctor who knows says so", "Usitumie pamoja isipokuwa daktari anayejua akuambie"]) : some ? say(["The label says to take care", "Maelezo yanasema uwe mwangalifu"]) : f.failed ? say(["We could not read the labels just now", "Hatukuweza kusoma maelezo kwa sasa"]) : say(["Nothing found in the labels", "Hakuna kilichopatikana kwenye maelezo"])}</h3>
            {bad && <p className="mt-2 text-lg leading-relaxed">{f.danger}</p>}
            {some && <ul className="mt-4 space-y-3">{f.said.map((s) => <li key={s.text} className="border-l-[3px] border-white/40 pl-4 text-base leading-relaxed text-white/90" lang="en">{s.text}<span className="mt-1 block text-sm text-white/70">{say([`Label of ${s.from}`, `Maelezo ya ${s.from}`])}</span></li>)}</ul>}
            {!bad && !some && <p className="mt-2 text-[1.0625rem] leading-relaxed">{say(["This does not prove that they are safe together. Ask a pharmacist, and mention herbs and medicines you buy without a prescription.", "Hii haithibitishi kuwa ni salama pamoja. Muulize mfamasia, na utaje dawa za mitishamba na unazonunua bila cheti."])}</p>}
            {f.missing.length > 0 && <p className={cn("mt-3 text-base", bad || some ? "text-white/80" : "text-muted-foreground")}>{say([`No US label exists for: ${f.missing.join(", ")}.`, `Hakuna maelezo ya Marekani ya: ${f.missing.join(", ")}.`])}</p>}
          </article>
        );
      })}</div>
      {found && <p className="mt-4 text-base text-muted-foreground">{say(["Never stop a prescribed medicine by yourself because of this page. Ask first.", "Usiache dawa uliyoandikiwa kwa sababu ya ukurasa huu. Uliza kwanza."])}</p>}
    </section>
  );
}

/** All medicines, and the check of two or more together. */
export default function Medicines() {
  const say = useSay();
  const [q, setQ] = useState("");
  const groups = useMemo(() => [...new Set<string>(MEDICINES.map((m: Medicine) => String(m.group)))], []);
  const t = q.trim().toLowerCase(), list = MEDICINES.filter((m) => !t || `${m.name} ${m.us} ${m.use}`.toLowerCase().includes(t));
  return (
    <HealthShell path="/medicines" about="a medicine" title={["Medicines", "Dawa"]} lead={["What common medicines are for, their warnings, and which ones should not be taken together.", "Dawa za kawaida ni za nini, tahadhari zake, na zipi hazipaswi kutumiwa pamoja."]}>
      <Checker />
      <H2 id="list">{say(["Find a medicine", "Tafuta dawa"])}</H2>
      <label className="mt-4 flex h-12 max-w-xl items-center gap-3 rounded-full border border-border bg-card px-5 focus-within:border-primary"><Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden /><span className="sr-only">{say(["Find a medicine", "Tafuta dawa"])}</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={say(["Name, or what it is for", "Jina, au inatibu nini"])} className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" /></label>
      {groups.map((g) => { const rows = list.filter((m) => m.group === g).sort((a, b) => a.name.localeCompare(b.name)); return rows.length ? <section key={g} className="mt-8"><h3 className="font-serif text-xl font-bold">{g}</h3><ul className="mt-1 gap-x-10 sm:columns-2 lg:columns-3">{rows.map((m) => <li key={m.slug} className="break-inside-avoid border-b border-border"><Link to={`/medicines/${m.slug}`} className="group block py-2.5"><span className="block text-lg font-bold leading-snug group-hover:text-primary">{m.name}</span><span className="block text-base leading-snug text-muted-foreground">{m.use}</span></Link></li>)}</ul></section> : null; })}
      {!list.length && <p className="mt-8 text-lg text-muted-foreground">{say(["No medicine matches.", "Hakuna dawa inayolingana."])}</p>}
      <p className="mt-8 max-w-3xl text-base text-muted-foreground">{say(["Label text comes from openFDA, the public data of the US Food and Drug Administration. Names and strengths sold in Kenya can differ.", "Maelezo yanatoka openFDA, data ya umma ya Mamlaka ya Chakula na Dawa ya Marekani. Majina na nguvu za dawa zinazouzwa Kenya zinaweza kutofautiana."])}</p>
    </HealthShell>
  );
}

const HEADS: Record<string, [string, string]> = { "Used for": ["Used for", "Hutumika kwa"], "Serious warning": ["Serious warning", "Onyo kali"], "Do not take it if": ["Who should not take it", "Asiyepaswa kuitumia"], "Side effects": ["Side effects", "Athari"], "Pregnancy and breastfeeding": ["Pregnancy and breastfeeding", "Ujauzito na kunyonyesha"] };
export function MedicinePage() {
  const { slug = "" } = useParams(), say = useSay();
  const m = MEDICINES.find((x) => x.slug === slug);
  const [label, setLabel] = useState<Label | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => { let on = true; setLabel(undefined); setFailed(false); if (m) loadLabel(m).then((l) => { if (on) setLabel(l); }, () => { if (on) { setFailed(true); setLabel(null); } }); return () => { on = false; }; }, [m]);
  const answers = useNews(600, QUESTIONS_CATEGORY);
  if (!m) return <HealthShell path="/medicines" title={["Medicine not found", "Dawa haijapatikana"]} lead={["Choose one from the list.", "Chagua moja kwenye orodha."]}><Link to="/medicines" className="text-lg font-bold text-primary hover:underline">{say(["All medicines", "Dawa zote"])}</Link></HealthShell>;
  const own = (answers ?? []).filter((n) => n.title.toLowerCase().includes(m.name.toLowerCase().split(" ")[0])).slice(0, 4), parts = label ? labelParts(label) : [];
  const clash = MEDICINES.filter((o) => knownDanger(m, o)), year = String(label?.effective_time ?? "").slice(0, 4);
  return (
    <HealthShell path={`/medicines/${m.slug}`} about={m.name} crumb={{ to: "/medicines", label: ["Medicines", "Dawa"] }} meta={{ title: `${m.name}: Uses, Warnings and Interactions | OmpathStudy`, description: `${m.name}: used for ${m.use.toLowerCase()}. Warnings, side effects, pregnancy, and the medicines it should not be taken with.` }} title={[m.name, m.name]} lead={[`Used for: ${m.use.toLowerCase()}.${m.us !== m.name.toLowerCase() ? ` On US labels: ${m.us}.` : ""}`, `Dawa ya: ${m.use.toLowerCase()}.${m.us !== m.name.toLowerCase() ? ` Kwenye maelezo ya Marekani: ${m.us}.` : ""}`]}>
      {own.length > 0 && <ul className="mb-8 divide-y divide-border border-y border-border">{own.map((n) => <li key={n.id}><Link to={newsPath(n)} className="flex items-center justify-between gap-3 py-3.5 text-lg font-bold hover:text-primary">{n.title}<ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden /></Link></li>)}</ul>}
      {clash.length > 0 && <section className="rounded-2xl bg-[#8f1d1d] px-5 py-6 text-white sm:px-8"><h2 className="font-serif text-2xl font-bold">{say(["Dangerous with", "Ni hatari pamoja na"])}</h2><ul className="mt-3 divide-y divide-white/20">{clash.map((o) => <li key={o.slug} className="py-3 sm:grid sm:grid-cols-[14rem_1fr] sm:gap-5"><Link to={`/medicines/${o.slug}`} className="text-lg font-bold underline-offset-4 hover:underline">{o.name}</Link><p className="text-[1.0625rem] text-white/85">{knownDanger(m, o)}</p></li>)}</ul></section>}
      {label === undefined && <p className="mt-8 text-lg text-muted-foreground">{say(["Reading the official label\u2026", "Inasoma maelezo rasmi\u2026"])}</p>}
      {parts.length > 0 && <div lang="en"><p className="mt-10 text-base text-muted-foreground">{say([`From the official US label${year ? `, ${year}` : ""}. It is written for health workers.`, `Kutoka maelezo rasmi ya Marekani${year ? `, ${year}` : ""}. Yameandikwa kwa Kiingereza kwa wahudumu wa afya.`])}</p>{parts.map((p) => <section key={p.h}><H2 className="mt-8">{say(HEADS[p.h] ?? [p.h, p.h])}</H2><p className="mt-3 max-w-3xl text-[1.0625rem] leading-relaxed">{p.t}</p></section>)}{label?.set_id && <a href={`https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${label.set_id}`} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-1.5 text-base font-bold text-primary hover:underline">{say(["Read the whole label", "Soma maelezo yote"])}<ExternalLink className="h-4 w-4" aria-hidden /></a>}</div>}
      {label === null && <p className="mt-8 max-w-3xl text-[1.0625rem] leading-relaxed">{failed ? say(["The label could not be loaded. Check your connection and open the page again.", "Maelezo hayakuweza kupakiwa. Angalia intaneti yako na ufungue tena."]) : say(["This medicine is not sold in the United States, so there is no US label. Read the leaflet in the packet and ask your pharmacist.", "Dawa hii haiuzwi Marekani, hivyo hakuna maelezo ya Marekani. Soma karatasi iliyo kwenye pakiti na umuulize mfamasia."])}</p>}
      <div className="mt-8 flex flex-wrap gap-2.5"><Link to="/medicines" className="inline-flex h-12 items-center rounded-full bg-primary px-6 text-base font-bold text-primary-foreground">{say(["Check it with another medicine", "Iangalie na dawa nyingine"])}</Link><Link to="/pharmacology" className="inline-flex h-12 items-center rounded-full border border-border px-6 text-base font-bold hover:border-primary/60">{say(["For students: pharmacology", "Kwa wanafunzi: famakolojia"])}</Link></div>
    </HealthShell>
  );
}
