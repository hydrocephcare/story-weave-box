import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import HealthShell, { Part, field } from "@/components/health/HealthShell";
import { LABS as LIST, LAB_GROUPS, rangeIn, rangeText, readLab } from "@/health/labs.js";
import { cn } from "@/lib/utils";

type Pair = readonly [string, string];
type Lab = { id: string; group: string; name: Pair; unit: string; other?: [string, number]; f: number[]; m: number[]; what: Pair; low: Pair | null; high: Pair | null };
const LABS = LIST as unknown as Lab[], GROUPS = Object.entries(LAB_GROUPS) as unknown as [string, Pair][];
const number = (s: string) => { const v = Number(s.replace(",", ".")); return s.trim() !== "" && Number.isFinite(v) && v >= 0 ? v : null; };
/** Where a value stands on a bar whose middle part is the usual range. 0 to 100. */
export function placeOnBar(value: number, [lo, hi]: number[]) {
  const top = hi >= 99 && lo > 0 && (hi === 99 || hi === 999) ? lo * 2 : hi;
  if (value < lo) return Math.max(3, (value / lo) * 30);
  if (value <= top) return 30 + ((value - lo) / (top - lo || 1)) * 40;
  return hi !== top ? 70 : Math.min(97, 70 + ((value - top) / top) * 30);
}

/** A laboratory report in plain words: choose the test, type the number, see where it stands. */
export default function LabResults() {
  const [params, setParams] = useSearchParams(), top = useRef<HTMLDivElement>(null);
  const lab = LABS.find((l) => l.id === params.get("test")) ?? LABS[0];
  const [sex, setSex] = useState("f"), [typed, setTyped] = useState(""), [lo, setLo] = useState(""), [hi, setHi] = useState(""), [other, setOther] = useState(false);
  const unit = other && lab.other ? lab.other[0] : lab.unit, value = number(typed), a = number(lo), b = number(hi), own = a !== null && b !== null && b > a ? [a, b] : null;
  const r = value === null ? null : readLab(lab, value, sex, own, unit), range = own ?? rangeIn(lab, sex, unit);
  const choose = (id: string) => { setParams({ test: id }, { replace: true }); setOther(false); setTyped(""); setLo(""); setHi(""); };
  const why = r?.state === "low" ? lab.low : r?.state === "high" ? lab.high : null;
  return (
    <HealthShell path="/lab-results" about="a laboratory result" title="What does my result mean?" lead="For adults who are not pregnant. Nothing you type is saved or sent." hero={
      <div ref={top} className="grid scroll-mt-28 overflow-hidden rounded-xl bg-background shadow-[0_30px_80px_-40px_rgb(6_40_38/0.4)] lg:grid-cols-[1fr_1.15fr]">
        <div className="space-y-6 px-5 py-6 sm:px-7 sm:py-8">
          <label className="block text-base font-bold">Test<select value={lab.id} onChange={(e) => choose(e.target.value)} className={field}>{GROUPS.map(([g, n]) => <optgroup key={g} label={n[0]}>{LABS.filter((l) => l.group === g).map((l) => <option key={l.id} value={l.id}>{l.name[0]}</option>)}</optgroup>)}</select></label>
          <div className="grid grid-cols-[1fr_auto] items-end gap-4"><label className="block text-base font-bold">Your number<input inputMode="decimal" value={typed} onChange={(e) => setTyped(e.target.value)} className={cn(field, "hx h-24 text-[1.6rem] font-semibold")} /></label>
            {lab.other ? <label className="block text-base font-bold"><span className="sr-only">Unit on your paper</span><select value={unit} onChange={(e) => setOther(e.target.value !== lab.unit)} className={cn(field, "h-24")}><option>{lab.unit}</option><option>{lab.other[0]}</option></select></label> : <span className="pb-5 text-[1.0625rem] text-foreground/60">{lab.unit}</span>}</div>
          {lab.f.join() !== lab.m.join() && <div role="group" aria-label="Woman or man" className="flex gap-2">{[["f", "Woman"], ["m", "Man"]].map(([k, l]) => <button key={k} type="button" aria-pressed={sex === k} onClick={() => setSex(k)} className={cn("h-12 rounded-lg px-5 text-base font-bold", sex === k ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06]")}>{l}</button>)}</div>}
          <details><summary className="cursor-pointer text-base font-bold text-primary">Use the range printed on my paper</summary><div className="flex items-center gap-4"><input aria-label="From" inputMode="decimal" value={lo} onChange={(e) => setLo(e.target.value)} className={field} /><span className="text-base">to</span><input aria-label="To" inputMode="decimal" value={hi} onChange={(e) => setHi(e.target.value)} className={field} /></div></details>
        </div>
        <div aria-live="polite" className={cn("flex flex-col justify-center px-5 py-6 text-white transition-colors sm:px-8 sm:py-9", !r ? "bg-[hsl(var(--ink))]" : r.state === "normal" ? "bg-[#0f5c46]" : r.now ? "bg-[#a32620]" : "bg-[#8a5a00]")}>
          <p className="text-base font-semibold text-white/75">{lab.name[0]}</p>
          <p className="hx mt-2 text-[1.35rem] leading-[1.12] sm:text-[1.6rem]">{!r ? lab.what[0] : r.state === "normal" ? "In the usual range" : r.state === "low" ? "Below the usual range" : "Above the usual range"}</p>
          <div className="relative mt-8" aria-hidden><div className="flex h-3 overflow-hidden rounded-lg"><span className="w-[30%] bg-white/20" /><span className="w-[40%] bg-white/70" /><span className="w-[30%] bg-white/20" /></div>{value !== null && <span style={{ left: `${placeOnBar(value, range)}%` }} className="absolute -top-2.5 h-8 w-8 -translate-x-1/2 rounded-full border-[6px] border-white bg-[hsl(var(--ink))] shadow-lg transition-[left] duration-500" />}</div>
          <p className="mt-6 text-base">Usual range: {rangeText(range)[0]} {unit}</p>
          {r?.now && <p className="mt-6 rounded-xl bg-white px-6 py-4 text-[1.0625rem] font-bold text-[#a32620]">This is far from normal. See a doctor today, and at once if you feel ill.</p>}
          {r && <p className="mt-6 text-[1.0625rem] leading-relaxed text-white/95">{r.state === "normal" ? lab.what[0] : (why ?? ["This is seldom a problem. Show the paper to the person who asked for the test."])[0]}</p>}
        </div>
      </div>}>
      <Part title="Before you worry about one number"><ul className="grid gap-8 text-[1.0625rem] leading-relaxed md:grid-cols-3 md:gap-8">{["One healthy person in twenty is a little outside the usual range.", "Children, pregnant women and older people have other ranges.", "Never start or stop a medicine because of a number. Take the paper to the person who asked for the test."].map((t) => <li key={t}>{t}</li>)}</ul></Part>
      <Part soft title="All tests" lead="Usual ranges for adults. Where women and men differ, this is the range for women."><div className="gap-x-8 sm:columns-2 lg:columns-3">{GROUPS.map(([g, n]) => <section key={g} className="mb-8 break-inside-avoid"><h3 className="hx text-[1.2rem]">{n[0]}</h3><ul className="mt-3">{LABS.filter((l) => l.group === g).map((l) => <li key={l.id}><button type="button" onClick={() => { choose(l.id); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="flex w-full items-baseline justify-between gap-4 py-2.5 text-left text-base hover:text-primary"><span className="font-semibold">{l.name[0]}</span><span className="text-right text-base text-foreground/60">{rangeText(l.f)[0]} {l.unit}</span></button></li>)}</ul></section>)}</div></Part>
    </HealthShell>
  );
}
