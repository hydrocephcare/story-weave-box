import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { STATIC_NOTES, findStaticNote } from "@/data/staticNotes";
import noteDrugLinks from "@/data/noteDrugLinks.json";
import { supabase } from "@/integrations/supabase/client";
import { buildBlogPath } from "@/lib/store";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, ChevronDown, Search } from "lucide-react";
import { ALL_PDRUGS, DRUG_GROUPS, isCancer } from "@/pharm";
import { CONDITIONS, CONDITION_GROUPS } from "@/pharm/conditions";
import { AE_LINKS, CELL_CYCLE, ENZYME_MNEMONICS, INTERACTIONS, ONC_CLASSES, ONC_EMERGENCIES, PREGNANCY_AVOID, PREGNANCY_SAFE, REGIMENS, RENAL_CAUTION, SUFFIXES } from "@/pharm/reference";
import { buildPharmDrill, DRILLS, type DrillKind } from "@/pharm/drills";
import type { PDrug } from "@/pharm/types";
import McqSeries, { ResultCard, type SeriesResult } from "@/components/clinical/McqSeries";
import { saveDrill } from "@/components/clinical/labs/shared";
import { CountTabs, MoreButton } from "@/components/PictureRow";
import { useMistakes } from "@/clinical/mistakes";

const CTRL = "h-11 rounded-lg border border-input bg-background px-3 text-[15px]";
/** Search on the left, the group to show on the right: the same bar on every list. */
const Filters = ({ q, setQ, placeholder, group, setGroup, all, groups }: { q: string; setQ: (v: string) => void; placeholder: string; group?: string; setGroup?: (g: string) => void; all?: string; groups?: readonly string[] }) => (
  <div className="flex flex-col gap-3 sm:flex-row">
    <label className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={`${CTRL} w-full pl-10`} /></label>
    {setGroup && groups && <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label={all} className={`${CTRL} w-full sm:w-80`}><option value="all">{all}</option>{groups.map((g) => <option key={g} value={g}>{g}</option>)}</select>}
  </div>
);
const Section = ({ title, blurb, children }: { title: string; blurb?: string; children: React.ReactNode }) => (
  <section><h2 className="font-serif text-2xl font-bold first-letter:uppercase">{title}</h2>{blurb && <p className="mt-1 max-w-3xl text-muted-foreground">{blurb}</p>}<div className="mt-3">{children}</div></section>
);
const Fold = ({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode }) => (
  <details className="group border-b border-border"><summary className="flex cursor-pointer list-none items-start gap-3 py-3.5 [&::-webkit-details-marker]:hidden"><span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold leading-snug group-hover:text-primary">{title}</span>{sub && <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">{sub}</span>}</span><ChevronDown className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden /></summary><div className="pb-5 text-[15px] leading-relaxed">{children}</div></details>
);
const twoCol = "grid items-start gap-x-10 md:grid-cols-2";
const Label = ({ children, tone = "text-foreground" }: { children: React.ReactNode; tone?: string }) => <p className={`font-semibold ${tone}`}>{children}</p>;
const RED = "text-rose-700 dark:text-rose-400", GREEN = "text-emerald-700 dark:text-emerald-400", AMBER = "text-amber-700 dark:text-amber-400";
const Disclaimer = () => <p className="mt-10 flex items-start gap-2 text-[13px] text-muted-foreground"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Teaching summaries for revision. Doses and regimens differ between hospitals and change over time: always follow your national guideline, the hospital formulary and your consultant or pharmacist.</p>;

// ------------------------------------------------------------------ one drug
/** The notes that mention this drug, so you can go from the drug back to the disease. */
function NotesMentioning({ drugId, term }: { drugId: string; term?: string }) {
  const slugs = (noteDrugLinks.byDrug as Record<string, string[]>)[drugId] ?? [];
  const own = slugs.map((s) => findStaticNote(s)).filter((n): n is NonNullable<ReturnType<typeof findStaticNote>> => Boolean(n));
  // Notes from the database that mention the drug: looked up only when asked for, so a long list of cards stays quick.
  const [db, setDb] = useState<{ id: string; title: string; slug: string | null }[]>([]);
  useEffect(() => {
    if (!term) return;
    let on = true;
    Promise.resolve(supabase.from("articles").select("id,title,slug").eq("published", true).is("deleted_at", null).ilike("content", `%${term}%`).limit(6))
      .then((r) => { if (on) setDb((r.data ?? []) as { id: string; title: string; slug: string | null }[]); })
      .catch(() => { /* offline: the notes written for the site still show */ });
    return () => { on = false; };
  }, [term]);
  if (!own.length && !db.length) return null;
  const chip = "font-medium text-primary hover:underline";
  return (
    <div>
      <Label>In your notes</Label>
      <div className="mt-1 flex flex-col items-start gap-1">
        {own.map((n) => <Link key={n.slug} to={`/notes/${n.slug}`} className={chip}>{n.title.replace(/ \(.*\)$/, "")}</Link>)}
        {db.map((a) => <Link key={a.id} to={buildBlogPath({ id: a.id, title: a.title, slug: a.slug ?? undefined })} className={chip}>{a.title}</Link>)}
      </div>
    </div>
  );
}

/** The facts on one drug, in the order you would say them. */
function DrugFacts({ d, lookupNotes, test }: { d: PDrug; lookupNotes: boolean; test: boolean }) {
  return (
    <div className="space-y-4 text-[15px] leading-relaxed">
      <div><Label tone="text-primary">How it works</Label><p>{d.mech}</p></div>
      <div><Label tone={RED}>Adverse effects</Label><ul className="mt-0.5 list-disc space-y-0.5 pl-5">{d.ae.map((a) => <li key={a}>{a}</li>)}</ul></div>
      <div><Label tone={AMBER}>Avoid or take care when</Label><p>{d.caution}</p></div>
      <div><Label>Dose for teaching</Label><p>{d.dose}</p></div>
      <div><Label>Kidney, liver, pregnancy and children</Label><p>{d.special}</p></div>
      <NotesMentioning drugId={d.id} term={lookupNotes ? d.name.split(/[/( ]/)[0].toLowerCase() : undefined} />
      {test && <Link to={`/pharmacology/drug/${d.id}`} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">Test me on {d.name.split(" ")[0]} <ArrowRight className="h-4 w-4" aria-hidden /></Link>}
    </div>
  );
}

export function DrugCard({ d, defaultOpen = false, lookupNotes = false }: { d: PDrug; defaultOpen?: boolean; lookupNotes?: boolean }) {
  if (defaultOpen) return <div><p className="mb-4 text-muted-foreground">{d.cls}. {d.why}</p><DrugFacts d={d} lookupNotes={lookupNotes} test={false} /></div>;
  return <Fold title={<>{d.name} <span className="font-normal text-muted-foreground">{d.cls}</span></>} sub={d.why}><DrugFacts d={d} lookupNotes={lookupNotes} test /></Fold>;
}

// ------------------------------------------------------------------ browse
export function BrowseView() {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("all");
  const [all, setAll] = useState(false);
  const today = ALL_PDRUGS[Math.floor(Date.now() / 86_400_000) % ALL_PDRUGS.length];
  const list = useMemo(() => ALL_PDRUGS.filter((d) => (group === "all" || d.group === group) && (!q || `${d.name} ${d.cls} ${d.why} ${d.group}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => a.name.localeCompare(b.name)), [q, group]);
  const shown = all || q || group !== "all" ? list : list.slice(0, 40);
  return (
    <div>
      <Filters q={q} setQ={setQ} placeholder={`Search ${ALL_PDRUGS.length} drugs by name, class or use`} group={group} setGroup={setGroup} all="All drug groups" groups={DRUG_GROUPS} />
      {!q && group === "all" && <p className="mt-4 text-[15px]"><span className="text-muted-foreground">Drug of the day: </span><Link to={`/pharmacology/drug/${today.id}?card=1`} className="font-semibold text-primary hover:underline">{today.name}</Link></p>}
      <ul className={`mt-3 ${twoCol}`}>{shown.map((d) => <li key={d.id} className="min-w-0"><DrugCard d={d} /></li>)}</ul>
      {list.length === 0 && <p className="mt-6 text-muted-foreground">No drug matches that search.</p>}
      <MoreButton left={list.length - shown.length} onClick={() => setAll(true)} />
      <Disclaimer />
    </div>
  );
}

// ------------------------------------------------------------------ cancer drugs
export function CancerView() {
  const cancer = ALL_PDRUGS.filter((d) => isCancer(d.group));
  const groups = ["Cancer: cytotoxic chemotherapy", "Cancer: hormonal and targeted", "Cancer: supportive care"];
  return (
    <div className="space-y-12">
      <Section title="How chemotherapy works" blurb="Cancer cells divide faster than most normal cells, so drugs that attack dividing cells hit the tumour, and also the marrow, gut lining and hair follicles. That one idea explains most side effects.">
        <div className="border-b border-border">
          <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] py-2 text-[13px] font-semibold text-muted-foreground sm:grid-cols-[4rem_12rem_minmax(0,1fr)]"><span>Phase</span><span className="hidden sm:block">What happens</span><span>Drugs that act here</span></div>
          {CELL_CYCLE.map((r) => <div key={r.phase} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-2 border-t border-border py-3 text-[15px] sm:grid-cols-[4rem_12rem_minmax(0,1fr)]"><span className="font-bold text-primary">{r.phase}</span><span className="hidden text-muted-foreground sm:block">{r.what}</span><span className="text-foreground"><span className="text-muted-foreground sm:hidden">{r.what}. </span>{r.drugs}</span></div>)}
        </div>
      </Section>

      <Section title="The classes at a glance" blurb="Know the class, and you can predict the toxicity.">
        <ul className={twoCol}>
          {ONC_CLASSES.map((c) => <li key={c.cls} className="min-w-0 border-b border-border py-4 text-[15px] leading-relaxed"><p className="font-semibold">{c.cls}</p><p className="text-primary">{c.drugs}</p><p className="mt-1 text-muted-foreground"><b className="text-foreground">Mechanism:</b> {c.mech}</p><p className={RED}><b>Main toxicity:</b> {c.signature}</p></li>)}
        </ul>
      </Section>

      <Section title="Common regimens" blurb="Names you will hear on the oncology ward round.">
        <ul className={twoCol}>{REGIMENS.map((r) => <li key={r.cancer}><Fold title={r.cancer} sub={r.regimen}><p><b>Drugs:</b> {r.drugs}</p><p className={RED}><b>Watch for:</b> {r.watch}</p><p className="text-muted-foreground">{r.note}</p></Fold></li>)}</ul>
      </Section>

      <Section title="Oncology emergencies" blurb="Recognise them, and know the first move.">
        <ul className={twoCol}>{ONC_EMERGENCIES.map((e) => <li key={e.name}><Fold title={e.name}><p><b>Recognise:</b> {e.recognise}</p><p className="mt-1"><b className={RED}>Do:</b> {e.act}</p></Fold></li>)}</ul>
      </Section>

      {groups.map((g) => (
        <Section key={g} title={g.replace("Cancer: ", "")} blurb={g.endsWith("chemotherapy") ? "Tap a drug for mechanism, toxicity, cautions and dose." : undefined}>
          <ul className={twoCol}>{cancer.filter((d) => d.group === g).map((d) => <li key={d.id}><DrugCard d={d} /></li>)}</ul>
        </Section>
      ))}

      <Link to="/pharmacology?tab=practice&drill=toxicity" className="inline-block rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Quiz me on cancer-drug toxicities</Link>
      <Disclaimer />
    </div>
  );
}

// ------------------------------------------------------------------ conditions
export function ConditionsView() {
  const [sp] = useSearchParams();
  const focus = sp.get("c");
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => {
      const li = document.getElementById(`cond-${focus}`);
      if (!li) return;
      li.querySelector("details")?.setAttribute("open", "");
      li.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 150);
    return () => clearTimeout(t);
  }, [focus]);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string>("all");
  const list = CONDITIONS.filter((c) => (group === "all" || c.group === group) && (!q || `${c.name} ${c.first.join(" ")} ${c.alt.join(" ")} ${c.pearl}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <Filters q={q} setQ={setQ} placeholder={`Search ${CONDITIONS.length} conditions, or a drug`} group={group} setGroup={setGroup} all="All systems" groups={CONDITION_GROUPS} />
      <ul className={`mt-3 ${twoCol}`}>
        {list.map((c) => (
          <li key={c.id} id={`cond-${c.id}`} className="min-w-0 scroll-mt-24">
            <Fold title={c.name} sub={c.first[0]}>
              <div className="space-y-4">
                <div><Label tone={GREEN}>Give first</Label><ul className="list-disc space-y-0.5 pl-5">{c.first.map((x) => <li key={x}>{x}</li>)}</ul></div>
                {c.alt.length > 0 && <div><Label>Alternatives and add-ons</Label><ul className="list-disc space-y-0.5 pl-5">{c.alt.map((x) => <li key={x}>{x}</li>)}</ul></div>}
                <div><Label tone={RED}>Avoid</Label><ul className="list-disc space-y-0.5 pl-5">{c.avoid.map((x) => <li key={x}>{x}</li>)}</ul></div>
                <div><Label>Monitor</Label><p>{c.monitor}</p></div>
                <div><Label tone="text-primary">Remember</Label><p>{c.pearl}</p></div>
                {STATIC_NOTES.filter((n) => n.condition === c.id).map((n) => <Link key={n.slug} to={`/notes/${n.slug}`} className="block font-semibold text-primary hover:underline">Read the note: {n.title}</Link>)}
              </div>
            </Fold>
          </li>
        ))}
      </ul>
      {list.length === 0 && <p className="mt-6 text-muted-foreground">Nothing matches that search.</p>}
      <Disclaimer />
    </div>
  );
}

// ------------------------------------------------------------------ cheat sheets
function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="border-b border-border" style={{ ["--cols" as string]: head.length }}>
      <div className="hidden gap-x-3 py-2 text-[13px] font-semibold text-muted-foreground sm:grid sm:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))]">{head.map((h) => <span key={h}>{h}</span>)}</div>
      {rows.map((r, i) => (
        <div key={i} className="grid gap-x-3 gap-y-0.5 border-t border-border py-3 text-[15px] leading-relaxed first:border-t-0 sm:first:border-t sm:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))]">
          {r.map((c, k) => <span key={k} className={`min-w-0 ${k === 0 ? "font-bold text-foreground" : "text-muted-foreground"}`}>{k > 0 && <span className="mr-1 text-[13px] font-semibold text-foreground sm:hidden">{head[k]}: </span>}{c}</span>)}
        </div>
      ))}
    </div>
  );
}

export function CheatView() {
  const [tab, setTab] = useState<"suffix" | "interact" | "ae" | "preg" | "renal" | "enzyme">("suffix");
  const [q, setQ] = useState("");
  const f = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase());
  const tabs = [["suffix", "Name endings"], ["interact", "Interactions"], ["ae", "Side effects"], ["preg", "Pregnancy"], ["renal", "Kidney"], ["enzyme", "Enzymes"]] as const;
  return (
    <div className="space-y-5">
      <CountTabs label="Cheat sheets" value={tab} onChange={(id) => { setTab(id); setQ(""); }} tabs={tabs.map(([value, label]) => ({ value, label }))} />
      {(tab === "suffix" || tab === "interact" || tab === "ae") && <Filters q={q} setQ={setQ} placeholder="Search this list" />}
      {tab === "suffix" && <Table head={["Ending", "Class", "Examples"]} rows={SUFFIXES.filter((s) => f(`${s.stem} ${s.meaning} ${s.example}`)).map((s) => [s.stem, s.meaning, s.example])} />}
      {tab === "interact" && <Table head={["Drug", "With", "What happens", "Why"]} rows={INTERACTIONS.filter((i) => f(`${i.a} ${i.b} ${i.effect} ${i.why}`)).map((i) => [i.a, i.b, i.effect, i.why])} />}
      {tab === "ae" && <Table head={["Side effect", "Drugs", "Note"]} rows={AE_LINKS.filter((a) => f(`${a.effect} ${a.drugs.join(" ")} ${a.note}`)).map((a) => [a.effect, a.drugs.join("; "), a.note])} />}
      {tab === "preg" && (
        <div className="space-y-6">
          <Table head={["Avoid in pregnancy", "Risk"]} rows={PREGNANCY_AVOID.map((p) => [p.drug, p.harm])} />
          <div className="text-[15px]"><Label tone={GREEN}>Generally safe choices</Label><ul className="mt-1 list-disc space-y-0.5 pl-5">{PREGNANCY_SAFE.map((x) => <li key={x}>{x}</li>)}</ul></div>
        </div>
      )}
      {tab === "renal" && <Table head={["Drug", "In kidney impairment"]} rows={RENAL_CAUTION.map((r) => [r.drug, r.action])} />}
      {tab === "enzyme" && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {Object.values(ENZYME_MNEMONICS).map((m) => <div key={m.title} className="border-b border-border pb-4"><p className="font-serif text-xl font-bold">{m.title}</p><p className="mt-1 font-semibold text-primary">{m.mnemonic}</p><p className="mt-1 text-[15px] leading-relaxed">{m.words}</p></div>)}
        </div>
      )}
      <Disclaimer />
    </div>
  );
}

// ------------------------------------------------------------------ practice
export function PracticeView({ initial }: { initial?: DrillKind }) {
  const [kind, setKind] = useState<DrillKind | null>(initial ?? null);
  const [round, setRound] = useState(0);
  const [res, setRes] = useState<SeriesResult | null>(null);
  const mistakes = useMistakes();
  const qs = useMemo(() => (kind ? buildPharmDrill(kind, 10) : []), [kind, round]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!kind) return (
    <div>
      <ul className={twoCol}>
        {DRILLS.map((d) => <li key={d.id}><button type="button" onClick={() => { setKind(d.id); setRes(null); }} className="group flex w-full items-center gap-3 border-b border-border py-3.5 text-left"><span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold group-hover:text-primary">{d.label}</span><span className="block text-[13px] text-muted-foreground">{d.blurb}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/60 group-hover:text-primary" aria-hidden /></button></li>)}
      </ul>
      {mistakes.length > 0 && <p className="mt-6"><Link to="/clinical/mistakes" className="font-semibold text-primary hover:underline">Go over your {mistakes.length} mistake{mistakes.length === 1 ? "" : "s"}</Link></p>}
    </div>
  );
  const info = DRILLS.find((d) => d.id === kind)!;
  return (
    <div className="max-w-3xl space-y-4" key={`${kind}-${round}`}>
      <div className="flex items-center justify-between gap-2"><p className="font-serif text-2xl font-bold">{info.label}</p><button type="button" onClick={() => { setKind(null); setRes(null); }} className="font-semibold text-primary hover:underline">Change drill</button></div>
      {!res ? <McqSeries qs={qs} labels={qs.map((_, i) => `Question ${i + 1} of ${qs.length}`)} onFinish={(r) => { setRes(r); saveDrill(`pharm-${kind}`, "pharm", "pharmacology", r); }} finishLabel="See my score" /> : (
        <>
          <ResultCard title={`${info.label}: your score`} pct={res.pct}><p className="mt-1 text-xs text-muted-foreground">{res.hints} hint{res.hints === 1 ? "" : "s"} used. Questions you missed are saved in your mistakes notebook.</p></ResultCard>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setRes(null); setRound((r) => r + 1); }} className="rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground">Another round</button><Link to="/clinical/mistakes" className="rounded-full border border-border px-5 py-2.5 text-sm font-bold">Mistakes notebook ({mistakes.length})</Link></div>
        </>
      )}
    </div>
  );
}
