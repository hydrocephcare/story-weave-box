import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ClipboardCopy, Phone, Plus, X } from "lucide-react";
import AskMore from "@/components/health/AskMore";
import HealthNow from "@/components/health/HealthNow";
import { LEVEL, Soon } from "@/components/health/HealthArticle";
import { quiet, solid } from "@/components/health/HealthShell";
import { useCountry } from "@/health/country";
import { SIGNS, readSigns, signOf } from "@/health/signs.js";
import { SIGN_CARE } from "@/health/signCare.js";
import { conditionPath, shortName, topicPathOf } from "@/health/signPages.js";
import { SOON, answerOf, howLikely, howSoon, listOf, nextSign, shortList } from "@/health/think.js";
import { addressOf } from "@/lib/hosts.js";
import { cn } from "@/lib/utils";

type Condition = { id: string; name: string; topic: string; level: number; what: string; clue: string; tests: string; plan: string };
type Found = { c: Condition; share: number; fits: string[]; odd: string[]; missing: string[] };
type Sign = { id: string; name: string; ask: string; risk: boolean; danger: boolean };
export type Asked = { yes: string[]; no: string[]; skipped: string[] };
const cap = (t: string) => t.replace(/^./, (x) => x.toUpperCase());
const words = (ids: string[]) => cap(listOf(ids.map(shortName)));

/** The picture in words, to show to a health worker or to paste into an assistant. */
export function summaryOf({ yes, no }: Asked) {
  const { likely, miss } = shortList(yes, no) as { likely: Found[]; miss: Found[] };
  return [`My symptoms: ${yes.map(shortName).join(", ")}.`, no.length ? `I do not have: ${no.map(shortName).join(", ")}.` : "", `Could be: ${likely.map((x) => x.c.name).join("; ")}.`, miss.length ? `To rule out: ${miss.map((x) => x.c.name).join("; ")}.` : "", `How soon: ${SOON[howSoon(yes, no).level].title}.`, "It started: ", "Medicines I take: ", "Made with health.ompathstudy.com/symptoms (information, not a diagnosis)."].filter(Boolean).join("\n");
}

/** What the signs can mean: how soon to get care, the causes that fit, and the one question that would tell them apart. */
export default function SymptomResult({ asked, set }: { asked: Asked; set: (a: Asked) => void }) {
  const { yes, no, skipped } = asked, country = useCountry();
  const [student, setStudent] = useState(false), [copied, setCopied] = useState(false), [more, setMore] = useState("");
  const { likely, miss } = shortList(yes, no) as { likely: Found[]; miss: Found[] }, soon = howSoon(yes, no), ask = nextSign(yes, no, skipped) as Sign | null;
  const answer = (to: "yes" | "no" | "skipped") => ask && set({ ...asked, [to]: [...asked[to], ask.id] });
  const drop = (id: string) => set({ yes: yes.filter((x) => x !== id), no: no.filter((x) => x !== id), skipped });
  const add = (text: string) => { const r = readSigns(text); set({ yes: [...new Set([...yes.filter((x) => !r.no.includes(x)), ...r.yes])], no: [...new Set([...no.filter((x) => !r.yes.includes(x)), ...r.no])], skipped }); setMore(""); };
  const help = [...new Set(yes.flatMap((id) => (SIGN_CARE as Record<string, { help: string[] }>)[id]?.help.slice(0, 2) ?? []))].slice(0, 5);
  const found = [...likely, ...miss];
  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="min-w-0">
        <section aria-live="polite" className={cn("rounded-xl px-5 py-4", LEVEL[soon.level])}>
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3"><div><h2 className="hx text-[1.25rem]">{SOON[soon.level].title}</h2><p className="mt-0.5 text-base">{SOON[soon.level].text}{soon.why.length > 0 && soon.level > 1 ? ` The reason: ${listOf(soon.why.map(shortName))}.` : ""}</p></div>{soon.level === 3 && <a href={`tel:${country.ambulance}`} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#b3261e] px-5 font-bold text-white"><Phone className="h-4 w-4" aria-hidden />Call {country.ambulance}</a>}</div>
        </section>
        <p className="mt-5 text-[1.0625rem] leading-relaxed">{answerOf(yes, no)}</p>
        <div className="mt-7 flex items-end justify-between gap-4"><h2 className="hx text-[1.4rem]">What it could be</h2><div role="group" aria-label="View" className="flex rounded-lg bg-foreground/[0.06] p-1 text-[0.9375rem] font-bold">{([["Simple", false], ["Student", true]] as const).map(([l, v]) => <button key={l} type="button" aria-pressed={student === v} onClick={() => setStudent(v)} className={cn("h-8 rounded-md px-3", student === v && "bg-background shadow-sm")}>{l}</button>)}</div></div>
        {student ? (
          <div className="mt-4 overflow-x-auto rounded-xl border hx-line"><table className="w-full min-w-[46rem] text-left text-[0.9375rem] leading-snug"><thead className="hx-soft"><tr>{["Differential", "For", "Against", "What gives it away", "Investigation"].map((h) => <th key={h} className="px-4 py-3 font-bold">{h}</th>)}</tr></thead><tbody>{found.map((x) => <tr key={x.c.id} className="border-t hx-line align-top"><td className="px-4 py-3.5"><span className="font-bold">{x.c.name}</span>{x.c.topic && <a href={addressOf(topicPathOf(x.c))} className="mt-1 block font-medium text-primary hover:underline">Study notes and questions</a>}{miss.includes(x) && <span className="mt-1.5 block text-[0.8125rem] font-bold text-[#8c1d18] dark:text-[#f8bdb7]">Do not miss</span>}</td><td className="px-4 py-3.5">{words(x.fits)}</td><td className="px-4 py-3.5">{[...x.odd, ...x.missing].length ? [x.odd.length ? `Does not explain ${listOf(x.odd.map(shortName))}` : "", x.missing.length ? `No ${listOf(x.missing.map(shortName))}` : ""].filter(Boolean).join(". ") : "Nothing so far"}</td><td className="px-4 py-3.5">{x.c.clue}</td><td className="px-4 py-3.5">{x.c.tests}</td></tr>)}</tbody></table></div>
        ) : (
          <ul className="mt-3 divide-y divide-foreground/10 border-y hx-line">{likely.map((x, i) => (
            <li key={x.c.id} className="py-5">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><h3 className="hx text-[1.2rem] leading-snug">{x.c.id === "growth" ? x.c.name : <Link to={conditionPath(x.c)} className="text-primary hover:underline">{x.c.name}</Link>}</h3><span className="flex items-center gap-2 text-[0.875rem] font-semibold text-foreground/70"><span className="h-1.5 w-20 overflow-hidden rounded-full bg-foreground/10" aria-hidden><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(8, Math.min(94, x.share * 100))}%` }} /></span>{howLikely(x.share, i === 0)}</span><Soon level={x.c.level} className="sm:ml-auto" /></div>
              <p className="mt-2 text-base leading-relaxed">{x.c.what} {x.c.clue}</p>
              <p className="mt-2 text-[0.9375rem] text-foreground/70"><span className="font-bold text-foreground/85">Fits:</span> {listOf(x.fits.map(shortName))}{x.odd.length > 0 && <>. <span className="font-bold text-foreground/85">Does not explain:</span> {listOf(x.odd.map(shortName))}</>}</p>
              <details className="mt-2 text-[0.9375rem]"><summary className="cursor-pointer font-bold text-primary">How it is confirmed and treated</summary><p className="mt-2 leading-relaxed"><strong>Test:</strong> {x.c.tests}</p><p className="mt-1.5 leading-relaxed"><strong>Treatment:</strong> {x.c.plan}</p></details>
            </li>))}</ul>
        )}
        {!student && miss.length > 0 && <section className="mt-7"><h2 className="hx text-[1.2rem]">Less likely, but must not be missed</h2><ul className="mt-3 grid gap-3 sm:grid-cols-2">{miss.map((x) => <li key={x.c.id} className="rounded-xl border border-[#b3261e]/30 px-4 py-3.5"><Link to={conditionPath(x.c)} className="font-bold text-primary hover:underline">{x.c.name}</Link><p className="mt-1 text-[0.9375rem] leading-snug text-foreground/80">{x.c.clue}</p></li>)}</ul></section>}
        {soon.level < 3 && help.length > 0 && <section className="mt-8"><h2 className="hx text-[1.2rem]">What helps now</h2><ul className="mt-3 list-disc space-y-1.5 pl-5 text-base marker:text-primary">{help.map((h) => <li key={h}>{h}</li>)}</ul></section>}
        <AskMore asked={asked} causes={found.map((x) => x.c)} />
      </div>
      <div className="space-y-6 max-lg:order-first lg:sticky lg:top-24 lg:self-start">
        {ask && soon.level < 3 && <section className="rounded-xl bg-[hsl(var(--ink))] px-5 py-5 text-white dark:bg-white/[0.07]"><p className="text-[0.875rem] font-bold text-[#7fe3d3]">One question makes this clearer</p><p className="hx mt-1.5 text-[1.2rem] leading-snug">{ask.ask}</p><div className="mt-4 grid grid-cols-3 gap-2">{([["Yes", "yes"], ["No", "no"], ["Not sure", "skipped"]] as const).map(([l, v]) => <button key={v} type="button" onClick={() => answer(v)} className={cn("h-11 rounded-lg text-base font-bold", v === "skipped" ? "bg-white/15 hover:bg-white/25" : "bg-white text-[hsl(var(--ink))] hover:bg-white/90")}>{l}</button>)}</div></section>}
        <section className="rounded-xl border hx-line px-5 py-5"><h2 className="font-bold">Your symptoms</h2>
          <ul className="mt-3 flex flex-wrap gap-2">{[...yes.map((id) => [id, true] as const), ...no.map((id) => [id, false] as const)].map(([id, has]) => <li key={id}><button type="button" onClick={() => drop(id)} className={cn("inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-left text-[0.9375rem] font-semibold", has ? "bg-primary/10 text-primary" : "bg-foreground/[0.06] text-foreground/60")}>{has ? "" : "No "}{shortName(id)}<X className="h-3.5 w-3.5 shrink-0" aria-hidden /><span className="sr-only">Remove</span></button></li>)}</ul>
          <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (more.trim()) add(more); }}><label className="min-w-0 flex-1"><span className="sr-only">Add a symptom</span><input value={more} onChange={(e) => setMore(e.target.value)} list="all-signs" placeholder="Add another" className="h-10 w-full rounded-lg bg-foreground/[0.05] px-3 text-base outline-none focus:ring-2 focus:ring-primary/40" /></label><datalist id="all-signs">{(SIGNS as unknown as Sign[]).filter((s) => !s.risk).map((s) => <option key={s.id} value={shortName(s.id)} />)}</datalist><button type="submit" aria-label="Add" className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Plus className="h-5 w-5" aria-hidden /></button></form>
        </section>
        <HealthNow names={found.filter((x) => x.share > 0.03 || x.c.level > 1).map((x) => x.c.name)} className="" />
        <button type="button" onClick={() => { void navigator.clipboard?.writeText(summaryOf(asked)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }); }} className={cn(copied ? solid : quiet, "w-full")}>{copied ? <Check className="h-4 w-4" aria-hidden /> : <ClipboardCopy className="h-4 w-4" aria-hidden />}{copied ? "Copied" : "Copy for my doctor"}</button>
        <p className="text-[0.875rem] leading-relaxed text-foreground/60">This is information, not a diagnosis. Your symptoms are worked out on your own device.</p>
      </div>
    </div>
  );
}
export const known = (ids: unknown) => (Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string" && Boolean(signOf[x])) : []);
