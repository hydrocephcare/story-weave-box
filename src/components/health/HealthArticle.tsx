import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, ExternalLink, GraduationCap, Search, TriangleAlert, User } from "lucide-react";
import HealthShell, { wrap } from "@/components/health/HealthShell";
import HealthNow from "@/components/health/HealthNow";
import { conditionPath, linked, shortName } from "@/health/signPages.js";
import { SOON, howSoon, nextSign, rank } from "@/health/think.js";
import { setReader, useReader } from "@/health/reader";
import { addressOf } from "@/lib/hosts.js";
import { cn } from "@/lib/utils";

type Row = Record<string, string & number>;
type Block = { kind: string; text?: string; title?: string; items?: string[]; rows?: Row[] };
type Study = { to: string; name: string; clue: string; tests: string; plan: string; topic: string };
export type Article = { path: string; kind: string; name: string; title: string; description: string; lead: string; level: number; ids: string[]; sections: { id: string; h: string; blocks: Block[] }[]; faq: { q: string; a: string }[]; sources: { name: string; url: string }[]; related: { to: string; name: string }[]; topic?: string; study: Study[]; glance: [string, string][]; likely?: { name: string; topic: string }[]; condition?: { id: string; name: string; topic: string } | null; crumb: { to: string; label: string } };

export const LEVEL = ["bg-[#e3f3ea] text-[#0f5132] dark:bg-[#12372a] dark:text-[#a7e3c4]", "bg-[#e2f1f4] text-[#0b4a58] dark:bg-[#113640] dark:text-[#a5dbe8]", "bg-[#fdeeda] text-[#7a4300] dark:bg-[#402a10] dark:text-[#f6cf96]", "bg-[#fbe4e1] text-[#8c1d18] dark:bg-[#481a17] dark:text-[#f8bdb7]"];
/** How soon care is needed, in two or three words. */
export const Soon = ({ level, className }: { level: number; className?: string }) => <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2.5 py-1 text-[0.8125rem] font-bold", LEVEL[level], className)}>{SOON[level].short}</span>;

const textLink = "font-medium text-primary underline decoration-primary/35 underline-offset-[3px] hover:decoration-primary";
/** Text in which each disease or symptom that has a page is a link, the first time it is named. */
export function Words({ children, used }: { children: string; used: Set<string> }) {
  return <>{(linked(children, used) as (string | { to: string; text: string })[]).map((x, i) => (typeof x === "string" ? x : <Link key={i} to={x.to} className={textLink}>{x.text}</Link>))}</>;
}

function Draw({ b, used }: { b: Block; used: Set<string> }) {
  if (b.kind === "p") return <p><Words used={used}>{b.text!}</Words></p>;
  if (b.kind === "ul") return <ul className="list-disc space-y-2.5 pl-5 marker:text-primary">{b.items!.map((x) => <li key={x} className="pl-1"><Words used={used}>{x}</Words></li>)}</ul>;
  if (b.kind === "ol") return <ol className="grid gap-3 sm:grid-cols-2">{b.items!.map((x, i) => <li key={x} className="flex gap-3 rounded-xl hx-soft px-4 py-3.5 text-base leading-snug"><span className="hx mt-px text-primary">{i + 1}</span><span><Words used={used}>{x}</Words></span></li>)}</ol>;
  if (b.kind === "urgent") return <div className="rounded-xl bg-[#fbe4e1] px-5 py-5 text-[#6f1712] dark:bg-[#481a17] dark:text-[#fbd3cf]"><p className="flex items-center gap-2 font-bold"><TriangleAlert className="h-5 w-5" aria-hidden />{b.title}</p><ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-base">{b.items!.map((x) => <li key={x}>{x}</li>)}</ul></div>;
  if (b.kind === "signs") return (
    <ul className="grid gap-x-10 sm:grid-cols-2">{b.rows!.map((r) => <li key={r.name} className="flex items-center justify-between gap-4 border-b hx-line py-2.5 text-base"><Link to={r.to} className="font-medium text-primary hover:underline">{r.name}</Link><span className="flex shrink-0 items-center gap-2.5 text-[0.875rem] text-foreground/65">{r.how}<span className="flex gap-0.5" aria-hidden>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={cn("h-1.5 w-2.5 rounded-sm", n <= r.w ? "bg-primary" : "bg-foreground/10")} />)}</span></span></li>)}</ul>
  );
  if (b.kind === "alike") return (
    <div className="overflow-x-auto rounded-xl border hx-line"><table className="w-full min-w-[34rem] text-left text-base"><thead className="hx-soft text-[0.875rem]"><tr>{["Condition", "What is the same", "What points to it instead"].map((h) => <th key={h} className="px-5 py-3 font-bold">{h}</th>)}</tr></thead><tbody>{b.rows!.map((r) => <tr key={r.name} className="border-t hx-line align-top"><td className="px-5 py-3.5 font-bold">{r.to ? <Link to={r.to} className="text-primary hover:underline">{r.name}</Link> : r.name}</td><td className="px-5 py-3.5">{r.both}</td><td className="px-5 py-3.5">{r.other}</td></tr>)}</tbody></table></div>
  );
  return null;
}

/** One card of the side column. */
export const Side = ({ title, children }: { title: string; children: ReactNode }) => <section className="border-t-[3px] border-primary pt-4"><h2 className="hx text-lg">{title}</h2><div className="mt-2.5 text-base leading-relaxed">{children}</div></section>;
/** Questions people ask next, each with its answer in reach. The answers are in the page from the start, for readers and search engines. */
export function Asked({ list, used = new Set() }: { list: { q: string; a: string }[]; used?: Set<string> }) {
  return <div className="divide-y divide-foreground/10 border-y hx-line">{list.map((f, i) => <details key={f.q} open={i === 0} className="group py-1"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-[1.0625rem] font-bold hover:text-primary [&::-webkit-details-marker]:hidden"><h3>{f.q}</h3><ChevronDown className="h-5 w-5 shrink-0 text-primary transition-transform group-open:rotate-180" aria-hidden /></summary><p className="pb-5 pr-8 text-[1.0625rem] leading-relaxed text-foreground/85"><Words used={used}>{f.a}</Words></p></details>)}</div>;
}

/** One page for two readers: plain words, or the words of the ward. The choice is kept for every page. */
export function ReaderSwitch({ className }: { className?: string }) {
  const student = useReader() === "student";
  return <div role="group" aria-label="Who is reading" className={cn("inline-flex rounded-full bg-white/10 p-1 text-[0.9375rem] font-bold", className)}>{([["plain", "Plain words", User], ["student", "For students", GraduationCap]] as const).map(([id, label, Icon]) => <button key={id} type="button" aria-pressed={(id === "student") === student} onClick={() => setReader(id)} className={cn("inline-flex h-9 items-center gap-2 rounded-full px-4 transition-colors", (id === "student") === student ? "bg-white text-[hsl(var(--ink))]" : "text-white/80 hover:text-white")}><Icon className="h-4 w-4" aria-hidden />{label}</button>)}</div>;
}

const GAUGE = ["#5fd0a5", "#6cc7dc", "#f3b45c", "#f27c70"];
/** The few facts most readers came for, beside the title. */
export function Glance({ level, rows }: { level?: number; rows: [string, string][] }) {
  return (
    <div className="rounded-2xl bg-white/[0.08] px-5 py-5">
      {level !== undefined && <div className="pb-4"><p className="hx text-[1.2rem] leading-tight" style={{ color: GAUGE[level] }}>{SOON[level].short}</p><div className="mt-2.5 grid grid-cols-4 gap-1" aria-hidden>{GAUGE.map((c, i) => <span key={c} className="h-1.5 rounded-full" style={{ background: i <= level ? GAUGE[level] : "rgb(255 255 255 / 0.16)" }} />)}</div></div>}
      <dl className="divide-y divide-white/10">{rows.map(([k, v]) => <div key={k} className="grid grid-cols-[6.25rem_1fr] gap-3 py-2.5 text-[0.9375rem] leading-snug first:pt-0 last:pb-0"><dt className="text-white/60">{k}</dt><dd className="line-clamp-4 font-semibold">{v}</dd></div>)}</dl>
    </div>
  );
}

type Hit = { c: { id: string; name: string; slug: string; what: string; clue: string; level: number }; share: number };
/** The causes, which the reader can narrow down: each sign that is ticked moves the ones that fit to the top. */
function Finder({ ids, rows }: { ids: string[]; rows: Row[] }) {
  const [on, setOn] = useState<string[]>([]);
  const ask = useMemo(() => { const got: string[] = []; for (let i = 0; i < 9; i++) { const s = nextSign(ids, [], got); if (!s) break; got.push(s.id); } return got; }, [ids]);
  const list = useMemo(() => { const all = rank([...ids, ...on]) as Hit[], names = rows.map((r) => r.name as string), kept = on.length ? all.slice(0, 5) : names.map((n) => all.find((x) => x.c.name === n)).filter((x): x is Hit => Boolean(x)), top = kept[0]?.share || 1; return kept.map((x) => ({ ...x, part: Math.max(0.05, Math.sqrt(x.share / top)) })); }, [ids, on, rows]);
  const soon = howSoon([...ids, ...on]);
  return (
    <div>
      {ask.length > 1 && <div className="rounded-2xl hx-soft px-5 py-5"><p className="text-base font-bold">What else is there? Tick it, and the list below re-orders.</p><div className="mt-3 flex flex-wrap gap-2">{ask.map((id) => { const yes = on.includes(id); return <button key={id} type="button" aria-pressed={yes} onClick={() => setOn((l) => (yes ? l.filter((x) => x !== id) : [...l, id]))} className={cn("inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[0.9375rem] font-semibold transition-colors first-letter:uppercase", yes ? "border-primary bg-primary text-primary-foreground" : "hx-line bg-background hover:border-primary")}>{yes && <Check className="h-4 w-4" aria-hidden />}<span className="first-letter:uppercase">{shortName(id)}</span></button>; })}</div>{on.length > 0 && <p aria-live="polite" className="mt-4 flex flex-wrap items-center gap-3 text-base"><Soon level={soon.level} />{SOON[soon.level].title}.</p>}</div>}
      <ol className="mt-2">{list.map((x, i) => (
        <li key={x.c.id} className="grid grid-cols-[2rem_1fr] gap-x-3 border-b hx-line py-5 sm:grid-cols-[2.75rem_1fr]">
          <span className={cn("hx text-[1.5rem] leading-none", i ? "text-foreground/30" : "text-primary")}>{i + 1}</span>
          <div><div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2"><h3 className="hx text-[1.15rem] leading-snug">{x.c.id === "growth" ? x.c.name : <Link to={conditionPath(x.c)} className="hover:text-primary hover:underline">{x.c.name}</Link>}</h3><Soon level={x.c.level} /></div>
            <div className="mt-2.5 h-1 rounded-full bg-foreground/[0.08]" aria-hidden><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.round(x.part * 100)}%` }} /></div>
            <p className="mt-3 text-base leading-relaxed"><span className="text-foreground/65">{x.c.what}</span> {x.c.clue}</p></div>
        </li>))}</ol>
    </div>
  );
}

/** What a student needs beside the plain page. It comes from the same facts, and the long notes stay on their one page on the study site. */
function StudyView({ page }: { page: Article }) {
  return (
    <section id="study" className="scroll-mt-32 rounded-2xl border-2 border-primary/60 px-5 py-6 sm:px-7">
      <h2 className="hx text-[1.5rem] leading-tight">{page.kind === "symptom" ? "Differential diagnosis" : "In clinical words"}</h2>
      <div className="mt-3 divide-y divide-foreground/10">{page.study.map((c) => (
        <div key={c.name} className="py-4 text-base leading-relaxed">
          <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1"><h3 className="font-bold">{c.name}</h3>{c.topic && <a href={addressOf(c.topic)} className="inline-flex items-center gap-1.5 text-[0.9375rem] font-bold text-primary hover:underline"><GraduationCap className="h-4 w-4" aria-hidden />Notes and MCQs</a>}</div>
          <dl className="mt-1.5 grid gap-x-7 gap-y-1.5 sm:grid-cols-3">{[["Points to it", c.clue], ["Investigations", c.tests], ["Management", c.plan]].map(([k, v]) => <div key={k}><dt className="text-[0.875rem] font-bold text-primary">{k}</dt><dd className="leading-snug">{v}</dd></div>)}</dl>
        </div>))}</div>
    </section>
  );
}

const JUMPS: Record<string, string> = { what: "Meaning", meaning: "Meaning", causes: "Find the cause", difference: "Telling them apart", care: "At home", doctor: "When to see a doctor", tests: "Tests", symptoms: "Symptoms", risk: "Who gets it", treatment: "Treatment", alike: "Look-alikes" };
/** The page of a symptom or a condition: the answer and the facts first, then the causes to narrow down, then each question with its own heading. */
export default function HealthArticle({ page }: { page: Article }) {
  const used = useMemo(() => new Set([page.path]), [page.path]), student = useReader() === "student";
  used.clear(); used.add(page.path);
  // the first section only repeats the opening of the page, so the causes come first for the reader
  const parts = page.kind === "symptom" ? [...page.sections].sort((a, b) => Number(b.id === "causes") - Number(a.id === "causes")) : page.sections;
  const jumps = [...(student ? [["study", page.kind === "symptom" ? "Differential" : "In clinical words"]] : []), ...parts.map((s) => [s.id, JUMPS[s.id] ?? s.h]), ["questions", "Questions"]];
  const h = "hx text-[1.5rem] leading-tight sm:text-[1.7rem]";
  return (
    <HealthShell path={page.path} about={page.name} crumb={page.crumb} here={page.name} meta={{ title: page.title, description: page.description }} title={page.name} lead={page.lead} hero={<ReaderSwitch />} side={<Glance level={page.level} rows={page.glance} />}>
      <nav aria-label="On this page" className="sticky top-16 z-20 mt-2 border-b hx-line bg-background"><ul className={cn(wrap, "flex gap-6 overflow-x-auto [scrollbar-width:none]")}>{jumps.map(([id, l]) => <li key={id} className="shrink-0"><a href={`#${id}`} className="flex h-12 items-center text-[0.9375rem] font-bold text-foreground/75 hover:text-primary">{l}</a></li>)}</ul></nav>
      <div className={cn(wrap, "grid gap-x-16 gap-y-12 py-9 lg:grid-cols-[minmax(0,1fr)_17.5rem]")}>
        <article className="min-w-0">
          <HealthNow names={page.condition ? [page.condition.name] : (page.likely ?? []).map((c) => c.name)} />
          <div className="space-y-12">
            {student && <StudyView page={page} />}
            {parts.map((s) => <section key={s.id} id={s.id} className="scroll-mt-32"><h2 className={h}>{s.h}</h2><div className="mt-4 space-y-4 text-[1.0625rem] leading-[1.7] text-foreground/90">{s.blocks.map((b, i) => b.kind === "causes" ? <Finder key={page.path} ids={page.ids} rows={b.rows!} /> : s.id === "causes" ? null : <Draw key={i} b={b} used={used} />)}</div></section>)}
            <section id="questions" className="scroll-mt-32"><h2 className={cn(h, "mb-4")}>Common questions</h2><Asked list={page.faq} used={used} /></section>
            <section><h2 className="hx text-lg">Sources</h2><ul className="mt-2.5 space-y-1.5 text-[0.9375rem]">{page.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-baseline gap-1.5 text-primary hover:underline">{s.name}<ExternalLink className="h-3.5 w-3.5 self-center" aria-hidden /></a></li>)}</ul><p className="mt-3 text-[0.9375rem] text-foreground/65">For information. It does not replace a health worker who can examine you. <Link to="/how-we-write" className={textLink}>How we write and check</Link></p></section>
          </div>
        </article>
        <aside className="space-y-9 lg:sticky lg:top-32 lg:self-start">
          {page.topic && <a href={addressOf(page.topic)} className="group block rounded-2xl bg-primary px-5 py-5 text-primary-foreground"><GraduationCap className="h-6 w-6" aria-hidden /><span className="hx mt-3 block text-lg leading-snug">Study it in full</span><span className="mt-1 block text-[0.9375rem] leading-snug opacity-90">Notes, exam points and MCQs on OmpathStudy</span></a>}
          <Side title="More than one symptom?"><p>Type them all and see what fits best.</p><Link to="/symptoms" state={{ ids: page.kind === "symptom" ? page.ids : [] }} className="mt-4 inline-flex h-11 items-center gap-2 rounded-lg bg-foreground/[0.07] px-5 font-bold hover:bg-foreground/[0.12]"><Search className="h-4 w-4" aria-hidden />Check my symptoms</Link></Side>
          {page.related.length > 0 && <Side title={page.kind === "symptom" ? "Searched together" : "Similar conditions"}><ul className="space-y-2">{page.related.slice(0, 7).map((r) => <li key={r.to}><Link to={r.to} className="leading-snug text-primary hover:underline">{r.name}</Link></li>)}</ul></Side>}
          <Link to="/get-help" className="flex items-center justify-between rounded-lg border hx-line px-4 py-3 text-base font-bold hover:border-primary">Emergency numbers<ArrowRight className="h-4 w-4 text-primary" aria-hidden /></Link>
        </aside>
      </div>
    </HealthShell>
  );
}
