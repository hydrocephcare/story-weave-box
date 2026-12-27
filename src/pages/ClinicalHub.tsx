import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Calculator, ClipboardCheck, Gauge, HelpCircle, Layers, ListChecks, MessageSquare, Pill, ScanLine, ShieldAlert, Stethoscope, Timer, Workflow } from "lucide-react";
import PageBand from "@/components/PageBand";
import { MoreButton, rowGrid } from "@/components/PictureRow";
import UnitPhotoTile from "@/components/UnitPhotoTile";
import { photosOnce } from "@/components/UnitTile";
import { cn } from "@/lib/utils";
import { COLD } from "@/clinical/extras/cold";
import { BANK } from "@/clinical/bank";
import { STATIONS } from "@/clinical/stations";
import { ALL_CASES, BUILTIN_CASES, ROTATIONS, useGeneratedCases } from "@/clinical";
import { MODE_INFO } from "@/clinical/engine";
import { resetClinical, useClinicalProgress } from "@/clinical/progress";
import type { CaseDef, Rotation, Skill } from "@/clinical/types";
import { updateMetaTags } from "@/lib/seo";
import { matching, pickRound, roundHistory, startRound, topicsOf } from "@/clinical/wardRound";

const LEVEL = ["", "Foundation", "Core", "Challenging"];
const DEEP = ["full", "long"];

type Lab = { to: string; label: string; blurb: string; icon: typeof Stethoscope };
const LAB_GROUPS: { title: string; items: Lab[] }[] = [
  { title: "Test yourself", items: [
      { to: "/clinical/quiz", label: "Rapid-fire quiz", blurb: `${BANK.length}+ questions with reasoning`, icon: HelpCircle },
      { to: "/clinical/findings", label: "Normal or abnormal?", blurb: "Report findings like a doctor", icon: ClipboardCheck },
      { to: "/clinical/consultant", label: "Consultant interrogation", blurb: "Rapid-fire from every case", icon: Gauge },
      { to: "/clinical/cards", label: "Recall cards", blurb: "See a sign, name the causes", icon: Layers },
      { to: "/clinical/reason", label: "Reverse reasoning", blurb: "From a finding back to the disease", icon: Workflow },
  ] },
  { title: "Stations and procedures", items: [
      { to: "/clinical/osce", label: "OSCE circuit", blurb: "Six timed stations back to back", icon: Timer },
      { to: "/clinical/stations", label: "ECG & imaging", blurb: `${STATIONS.length} stations: describe, interpret, diagnose`, icon: ScanLine },
      { to: "/clinical/counsel", label: "Counselling", blurb: "Bad news, HIV, consent, suicide risk", icon: MessageSquare },
      { to: "/clinical/tools", label: "Ward tools", blurb: "Calculators, scores, normal values", icon: Calculator },
  ] },
  { title: "Reasoning and drugs", items: [
      { to: "/clinical/why", label: "Why ladders", blurb: "Keep asking why down to the physiology", icon: Layers },
      { to: "/clinical/traps", label: "Ward-round traps", blurb: "What lecturers catch you on", icon: ShieldAlert },
      { to: "/clinical/drugs", label: "Drug reasoning", blurb: "Why this drug, what can go wrong", icon: Pill },
      { to: "/pharmacology", label: "Pharmacology", blurb: "Cancer drugs, common-condition drugs, interactions", icon: Pill },
  ] },
  { title: "Track your learning", items: [
      { to: "/clinical/mistakes", label: "Mistakes notebook", blurb: "Everything you got wrong, until mastered", icon: ListChecks },
      { to: "/must-knows", label: "Unit must-knows", blurb: "What every Year 4 must know, tick by tick", icon: ClipboardCheck },
  ] },
];

const TABS = [{ id: "cases", label: "Cases" }, { id: "round", label: "Ward round" }, { id: "labs", label: "Skill labs" }, { id: "review", label: "My progress" }] as const;
const PHOTOS = photosOnce(ROTATIONS.map((r) => r.label));
const FIRST = 20;
const tone = (n: number) => (n >= 75 ? "text-emerald-700 dark:text-emerald-400" : n >= 50 ? "text-amber-700 dark:text-amber-400" : "text-rose-700 dark:text-rose-400");
const choice = (on: boolean) => cn("rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors", on ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground");
const field = "h-10 rounded-lg border border-input bg-background px-3 text-sm";

/** Which case best trains a weak skill: the one with most questions of that kind, least recently done. */
function pickForSkill(skill: Skill, last: Record<string, { at: number; score: number }>): CaseDef | undefined {
  const weight = (c: CaseDef) => [...c.interpret, ...c.consultant, c.mgmt, c.dx.q, ...(c.event ? [c.event.q] : [])].filter((q) => q.skill === skill).length;
  return [...ALL_CASES].sort((a, b) => (weight(b) - weight(a)) || ((last[a.id]?.at ?? 0) - (last[b.id]?.at ?? 0)))[0];
}

export default function ClinicalHub() {
  const navigate = useNavigate();
  useGeneratedCases();
  const prog = useClinicalProgress();
  const [params, setParams] = useSearchParams();
  const rot: Rotation | "all" = ROTATIONS.find((r) => r.id === params.get("rot"))?.id ?? "all";
  const put = (key: string, value: string | null) => setParams((p) => { const n = new URLSearchParams(p); if (value) n.set(key, value); else n.delete(key); return n; }, { replace: true });
  const setRot = (r: string) => put("rot", r === "all" ? null : r);
  const [all, setAll] = useState(false);
  const [level, setLevel] = useState(0);
  const [mode, setMode] = useState("full");
  const [q, setQ] = useState("");
  const [wrRot, setWrRot] = useState<Rotation | "all">("all");
  const [wrQ, setWrQ] = useState("");
  const [wrN, setWrN] = useState(4);
  const tab = (TABS.find((t) => t.id === params.get("tab"))?.id ?? "cases") as (typeof TABS)[number]["id"];
  const setTab = (id: string) => put("tab", id === "cases" ? null : id);

  useEffect(() => setAll(false), [rot, level, q]);
  useEffect(() => { updateMetaTags({ title: "Clinical reasoning simulator — Year 4 ward-round revision | Ompath Study", description: "Practise ward rounds on realistic patients: take a history, examine, build differentials, interpret investigations, handle emergencies and face the consultant." }); }, []);

  const list = useMemo(() => ALL_CASES.filter((c) => (rot === "all" || c.rotation === rot) && (!level || c.level === level) && (!q.trim() || `${c.title} ${c.vignette}`.toLowerCase().includes(q.trim().toLowerCase()))), [rot, level, q, ALL_CASES.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = (c: CaseDef, m = mode) => navigate(`/clinical/case/${c.id}?mode=${m}`);
  const random = (filter?: (c: CaseDef) => boolean, m = mode) => {
    const pool = ALL_CASES.filter(filter ?? (() => true));
    const unseen = pool.filter((c) => !prog.lastByCase[c.id]);
    const pick = (unseen.length ? unseen : pool)[Math.floor(Math.random() * (unseen.length ? unseen.length : pool.length))];
    if (pick) open(pick, m);
  };
  const due = ALL_CASES.filter((c) => { const a = prog.lastByCase[c.id]; return a && a.score < 75 && Date.now() - a.at > 2 * 86_400_000; });
  const weakCase = prog.weak[0] ? pickForSkill(prog.weak[0].skill, prog.lastByCase) : undefined;
  const weakQs = Object.values(prog.drills).filter(([r, s]) => s - r > 0).length;
  const byRot = (r: Rotation) => { const cs = ALL_CASES.filter((c) => c.rotation === r); return { n: cs.length, done: cs.filter((c) => prog.lastByCase[c.id]).length }; };

  const tried = prog.totalCases > 0;
  const caseName = (c: CaseDef) => (DEEP.includes(mode) ? c.title : `${ROTATIONS.find((x) => x.id === c.rotation)!.label} patient`);
  const shown = all ? list : list.slice(0, FIRST);
  const quick = "rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:border-white hover:bg-white/10";
  const pool = matching(ALL_CASES, wrRot, wrQ);
  const topics = topicsOf(matching(ALL_CASES, wrRot, ""));
  const n = Math.min(wrN, pool.length);
  const history = roundHistory();
  const roundLabel = `${wrRot === "all" ? "Mixed" : ROTATIONS.find((r) => r.id === wrRot)?.short}${wrQ.trim() ? `: ${wrQ.trim()}` : ""}`;

  const caseRow = (c: CaseDef, note?: string) => {
    const a = prog.lastByCase[c.id]; const r = ROTATIONS.find((x) => x.id === c.rotation)!;
    return (
      <li key={c.id} className="min-w-0">
        <button type="button" onClick={() => open(c)} className="group flex h-full w-full items-start gap-4 border-b border-border py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-snug group-hover:text-primary">{caseName(c)}</span>
            <span className="mt-1 block text-[13px] leading-relaxed text-muted-foreground">{mode === "cold" ? COLD[c.id] ?? c.vignette : c.vignette}</span>
            <span className="mt-1.5 block text-[13px] text-muted-foreground">{note ?? r.label} · {LEVEL[c.level]}{c.emergency && mode !== "cold" && <> · <span className="font-semibold text-rose-700 dark:text-rose-400">Emergency</span></>}{a && <> · <span className={cn("font-semibold", tone(a.score))}>Last score {a.score}%</span></>}</span>
          </span>
          <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/60 group-hover:text-primary" aria-hidden />
        </button>
      </li>
    );
  };

  return (
    <main>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Clinical cases" }]}
        title="Clinical cases"
        lead="Meet a patient, take the history, examine, read the results, treat the emergency and answer the consultant. Every step explains why."
        search={tab === "cases" ? { value: q, onChange: setQ, placeholder: "Search cases, for example chest pain, malaria, seizure" } : undefined}
        aside={<div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => random()} className="rounded-full bg-[hsl(var(--highlight))] px-4 py-2 text-sm font-bold text-[hsl(var(--ink))] hover:opacity-90">Random patient</button>
          <button type="button" onClick={() => open(BUILTIN_CASES[Math.floor(Date.now() / 86_400_000) % BUILTIN_CASES.length], "full")} className={quick}>Case of the day</button>
          <button type="button" onClick={() => random((c) => Boolean(c.emergency || c.event), "emergency")} className={quick}>Emergency</button>
        </div>}
        tabsLabel="Sections" tabs={TABS.map((t, i) => ({ value: i, label: t.label }))} tab={TABS.findIndex((t) => t.id === tab)} onTab={(i) => setTab(TABS[i ?? 0].id)}
      />

      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        {tab === "cases" && (
          <section aria-label="Cases">
            {rot === "all" && !q.trim() && (
              <ul className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {ROTATIONS.map((r, i) => { const s = byRot(r.id); return <li key={r.id} className={cn("min-w-0", i === 0 && "col-span-2 sm:col-span-1")}><UnitPhotoTile name={r.label} photo={PHOTOS.get(r.label)} to={`/clinical?rot=${r.id}`} detail={`${s.n} cases${s.done ? `, ${s.done} done` : ""}`} className={i === 0 ? "aspect-[8/3] sm:aspect-[4/3]" : undefined} /></li>; })}
              </ul>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <select value={rot} onChange={(e) => setRot(e.target.value)} aria-label="Rotation" className={cn(field, "w-full sm:w-64")}>
                <option value="all">All rotations ({ALL_CASES.length})</option>
                {ROTATIONS.map((r) => <option key={r.id} value={r.id}>{r.label} ({byRot(r.id).n})</option>)}
              </select>
              <select value={level} onChange={(e) => setLevel(Number(e.target.value))} aria-label="Difficulty" className={cn(field, "min-w-0 flex-1 sm:w-40 sm:flex-none")}>
                {[0, 1, 2, 3].map((l) => <option key={l} value={l}>{l ? LEVEL[l] : "Any level"}</option>)}
              </select>
              <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label="How to practise" className={cn(field, "min-w-0 flex-1 sm:w-60 sm:flex-none")}>
                {Object.entries(MODE_INFO).map(([id, m]) => <option key={id} value={id}>{m.label}</option>)}
              </select>
              <p className="basis-full text-[13px] text-muted-foreground">{list.length} case{list.length === 1 ? "" : "s"}. {MODE_INFO[mode]?.blurb.replace(" — ", ", ")}</p>
            </div>
            <ul className={cn("mt-2", rowGrid)}>{shown.map((c) => caseRow(c))}</ul>
            {list.length === 0 && <p className="mt-10 text-center text-muted-foreground">No cases match. Clear the search or choose another rotation.</p>}
            <MoreButton left={list.length - shown.length} onClick={() => setAll(true)} />
          </section>
        )}

        {tab === "round" && (
          <section aria-label="Ward round" className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <h2 className="font-serif text-2xl font-bold">Set up a ward round</h2>
              <p className="mt-1 text-muted-foreground">See several patients one after another, then get one score for the whole round.</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold">Unit
                  <select value={wrRot} onChange={(e) => { setWrRot(e.target.value as Rotation | "all"); setWrQ(""); }} className={cn(field, "mt-1.5 w-full font-normal")}>
                    <option value="all">All units</option>
                    {ROTATIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </select>
                </label>
                <label className="text-sm font-semibold">Topic, if you want one
                  <input value={wrQ} onChange={(e) => setWrQ(e.target.value)} list="round-topics" placeholder="For example burns or hernia" className={cn(field, "mt-1.5 w-full font-normal")} />
                  <datalist id="round-topics">{topics.map((t) => <option key={t.label} value={t.label} />)}</datalist>
                </label>
              </div>
              <p className="mt-5 text-sm font-semibold">Patients</p>
              <div className="mt-1.5 inline-flex rounded-full bg-muted p-1" role="group" aria-label="Number of patients">{[3, 4, 6, 8].map((k) => <button key={k} type="button" onClick={() => setWrN(k)} aria-pressed={wrN === k} className={choice(wrN === k)}>{k}</button>)}</div>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <button type="button" disabled={pool.length === 0} onClick={() => { const url = startRound(pickRound(pool, n, prog.lastByCase), roundLabel, mode); if (url) navigate(url); }} className="rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground hover:opacity-90 disabled:opacity-40">Start with {n} patient{n === 1 ? "" : "s"}</button>
                <span className="text-sm text-muted-foreground">{pool.length} matching case{pool.length === 1 ? "" : "s"}</span>
              </div>
            </div>
            <div>
              <h2 className="font-serif text-2xl font-bold">{history.length ? "Your recent rounds" : "Topics you can choose"}</h2>
              {history.length > 0
                ? <ul className="mt-2">{history.slice(0, 6).map((h) => <li key={h.at} className="flex items-center justify-between gap-3 border-b border-border py-3"><span className="min-w-0"><span className="block font-semibold">{h.title}</span><span className="text-[13px] text-muted-foreground">{h.n} patients · {new Date(h.at).toLocaleDateString()}</span></span><b className={tone(h.avg)}>{h.avg}%</b></li>)}</ul>
                : <ul className="mt-2 grid grid-cols-2 gap-x-6">{topics.map((t) => <li key={t.label}><button type="button" onClick={() => setWrQ(wrQ === t.label ? "" : t.label)} aria-pressed={wrQ === t.label} className={cn("w-full border-b border-border py-2.5 text-left text-[15px]", wrQ === t.label ? "font-bold text-primary" : "hover:text-primary")}>{t.label}</button></li>)}</ul>}
            </div>
          </section>
        )}

        {tab === "labs" && (
          <section aria-label="Skill labs" className="grid gap-x-14 gap-y-10 md:grid-cols-2">
            {LAB_GROUPS.map((g) => (
              <div key={g.title}>
                <h2 className="font-serif text-2xl font-bold">{g.title}</h2>
                <ul className="mt-1">
                  {g.items.map((l) => (
                    <li key={l.to}><Link to={l.to} className="group flex items-center gap-4 border-b border-border py-3.5"><l.icon className="h-5 w-5 shrink-0 text-primary" aria-hidden /><span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold leading-snug group-hover:text-primary">{l.label}</span><span className="block text-[13px] leading-snug text-muted-foreground">{l.blurb}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/60 group-hover:text-primary" aria-hidden /></Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        {tab === "review" && (tried || weakQs > 0 || prog.practice > 0 ? (
          <section aria-label="My progress" className="grid gap-x-14 gap-y-10 md:grid-cols-2">
            <div>
              <h2 className="font-serif text-2xl font-bold">Your skills</h2>
              <p className="mt-1 text-muted-foreground">{prog.totalCases} of {ALL_CASES.length} cases tried, {prog.practice} drills, {prog.streak} day{prog.streak === 1 ? "" : "s"} in a row.</p>
              <ul className="mt-4 space-y-3">
                {prog.skillPct.map((s) => <li key={s.skill}><div className="flex justify-between text-sm"><span>{s.label}</span><span className={cn("font-semibold", s.pct === null ? "text-muted-foreground" : tone(s.pct))}>{s.pct === null ? "Not tried" : `${s.pct}%`}</span></div><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${s.pct ?? 0}%` }} /></div></li>)}
              </ul>
              {prog.attempts.length > 0 && <button type="button" onClick={() => { if (window.confirm("Clear all your case progress on this device?")) resetClinical(); }} className="mt-5 text-sm text-muted-foreground underline hover:text-foreground">Clear my progress</button>}
            </div>
            <div>
              <h2 className="font-serif text-2xl font-bold">Do these next</h2>
              <ul className="mt-1">
                {weakQs > 0 && <li><Link to="/clinical/quiz" className="group flex items-center gap-3 border-b border-border py-3.5"><span className="flex-1 text-[15px] font-semibold group-hover:text-primary">{weakQs} question{weakQs === 1 ? "" : "s"} you missed</span><ArrowRight className="h-4 w-4 text-muted-foreground/60" aria-hidden /></Link></li>}
                {weakCase && caseRow(weakCase, `Practises ${prog.weak[0].label.toLowerCase()}, your weakest skill`)}
                {due.filter((c) => c.id !== weakCase?.id).slice(0, 5).map((c) => caseRow(c, "Try this again"))}
                <li><Link to="/clinical/mistakes" className="group flex items-center gap-3 border-b border-border py-3.5"><span className="flex-1"><span className="block text-[15px] font-semibold group-hover:text-primary">Mistakes notebook</span><span className="block text-[13px] text-muted-foreground">Everything you got wrong, until you master it</span></span><ArrowRight className="h-4 w-4 text-muted-foreground/60" aria-hidden /></Link></li>
              </ul>
            </div>
          </section>
        ) : (
          <section className="py-10 text-center"><h2 className="font-serif text-2xl font-bold">No cases done yet</h2><p className="mx-auto mt-1 max-w-md text-muted-foreground">Finish one patient and your score for each skill shows here, with what to practise next.</p><button type="button" onClick={() => random()} className="mt-5 rounded-xl bg-primary px-6 py-3 font-bold text-primary-foreground hover:opacity-90">See a patient</button></section>
        ))}
      </div>
    </main>
  );
}
