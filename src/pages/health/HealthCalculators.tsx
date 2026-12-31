import { useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import HealthShell, { field, wrap } from "@/components/health/HealthShell";
import { bmi, cycleDays, energy, heartZones, mgToMmol, pregnancy, pressure, sugar } from "@/health/numbers.js";
import { cn } from "@/lib/utils";

const TONES = { good: "bg-[#0f5c46]", watch: "bg-[#8a5a00]", bad: "bg-[#a32620]" } as const;
type Tone = keyof typeof TONES;
const BMI: Record<string, [Tone, string]> = { under: ["watch", "Below the healthy range"], healthy: ["good", "In the healthy range"], over: ["watch", "Above the healthy range"], obese: ["bad", "Far above the healthy range: talk to a health worker"] };
const BP: Record<string, [Tone, string, string]> = {
  low: ["watch", "Low", "Normal for some people. See a health worker if you feel dizzy or faint."],
  normal: ["good", "Normal", "Check again once a year."],
  raised: ["watch", "A little raised", "Not yet high blood pressure. Less salt, more walking, and check again within 3 months."],
  high: ["bad", "High", "Measure again on two other days and see a health worker, even if you feel well."],
  crisis: ["bad", "Dangerously high", "Rest 5 minutes and measure again. Still this high: go to hospital today. With chest pain, headache, blurred sight, weakness or trouble breathing: go now."],
};
const SUGAR: Record<string, [Tone, string, string]> = {
  low: ["bad", "Low", "Take sugar, juice or a sweet drink now and check again in 15 minutes. Too sleepy to swallow: hospital at once."],
  normal: ["good", "Normal", "In the usual range for this time."],
  raised: ["watch", "Higher than normal", "May be early diabetes. Ask a clinic for a proper test."],
  diabetes: ["bad", "In the range of diabetes", "See a health worker this week for a second test. With vomiting, great thirst or deep breathing: go today."],
};
const today = () => new Date().toLocaleDateString("en-CA");
const num = (s: string, lo: number, hi: number) => { const v = Number(s); return s !== "" && v >= lo && v <= hi ? v : null; };
const day = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });

type FieldProps = { label: string; unit?: string; value: string; set: (v: string) => void };
const Num = ({ label, unit, value, set }: FieldProps) => <label className="block min-w-0 text-base font-bold">{label}{unit && <span className="font-normal text-foreground/60"> ({unit})</span>}<input type="number" inputMode="decimal" min={0} value={value} onChange={(e) => set(e.target.value)} className={cn(field, "h-12 text-[1.35rem] font-semibold")} /></label>;
const Day = ({ label, value, set }: FieldProps) => <label className="block min-w-0 text-base font-bold">{label}<input type="date" max={today()} value={value} onChange={(e) => set(e.target.value)} className={field} /></label>;
const Pick = ({ label, value, set, options }: FieldProps & { options: [string, string][] }) => <label className="block min-w-0 text-base font-bold">{label}<select value={value} onChange={(e) => set(e.target.value)} className={field}>{options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>;
type Answer = { tone?: Tone; big?: string; title: string; text: ReactNode } | null;

/** What each calculator is called, and the question it answers. */
export const CALCULATORS = [
  ["bmi", "Weight (BMI)", "Is my weight healthy?"], ["pressure", "Blood pressure", "Is my blood pressure normal?"], ["sugar", "Blood sugar", "Is my blood sugar normal?"], ["pregnancy", "Due date", "When is my baby due?"],
  ["cycle", "Period and fertile days", "When is my next period?"], ["heart", "Exercise heart rate", "How hard should I exercise?"], ["energy", "Daily energy", "How much energy do I need?"],
] as const;

/** One calculator at a time: the numbers on the left, the answer on the right. */
export default function HealthCalculators() {
  const { hash } = useLocation(), go = useNavigate();
  const [id, , question] = CALCULATORS.find(([k]) => k === hash.slice(1)) ?? CALCULATORS[0];
  const [v, setV] = useState<Record<string, string>>({ cycle: "28", when: "fasting", unit: "mmol", sex: "f", level: "1.375" });
  const f = (k: string) => ({ value: v[k] ?? "", set: (x: string) => setV((s) => ({ ...s, [k]: x })) }), g = (k: string) => v[k] ?? "";
  const kg = num(g("kg"), 25, 350), cm = num(g("cm"), 120, 230), top = num(g("top"), 50, 280), low = num(g("low"), 30, 180), raw = num(g("sugar"), 0.5, 900), age = num(g("age"), 18, 100), cyc = num(g("cycle"), 21, 40);
  const mmol = raw === null ? null : g("unit") === "mg" ? mgToMmol(raw) : raw <= 60 ? raw : null;
  const period = <><Day label="First day of your last period" {...f("lmp")} /><Num label="Length of your cycle" unit="days" {...f("cycle")} /></>, body = <><Num label="Weight" unit="kg" {...f("kg")} /><Num label="Height" unit="cm" {...f("cm")} /></>;
  const made: Record<string, [ReactNode, () => Answer]> = {
    bmi: [body, () => { if (!kg || !cm) return null; const b = bmi(kg, cm); return { tone: BMI[b.band][0], big: b.value.toFixed(1), title: BMI[b.band][1], text: `A healthy weight for your height is ${b.from} to ${b.to} kg. Not for pregnancy, or for people with a lot of muscle.` }; }],
    pressure: [<><Num label="Upper number" unit="mmHg" {...f("top")} /><Num label="Lower number" unit="mmHg" {...f("low")} /></>, () => { if (!top || !low || top <= low) return null; const p = BP[pressure(top, low)]; return { tone: p[0], big: `${top}/${low}`, title: p[1], text: `${p[2]} In pregnancy, 140/90 or more needs a clinic the same day.` }; }],
    sugar: [<><Num label="Blood sugar" unit={g("unit") === "mg" ? "mg/dL" : "mmol/L"} {...f("sugar")} /><Pick label="Unit" {...f("unit")} options={[["mmol", "mmol/L"], ["mg", "mg/dL"]]} /><Pick label="When was it taken?" {...f("when")} options={[["fasting", "Before eating (8 hours)"], ["random", "2 hours after a meal, or any time"]]} /></>, () => { if (mmol === null) return null; const s = SUGAR[sugar(mmol, g("when"))]; return { tone: s[0], big: `${mmol} mmol/L`, title: s[1], text: s[2] }; }],
    pregnancy: [period, () => { const p = g("lmp") && cyc ? pregnancy(g("lmp"), cyc, today()) : null; return p?.ok ? { big: day(p.due), title: `${p.weeks} weeks and ${p.days} days along`, text: "Most babies come within two weeks of this day. An early scan is more exact. Start antenatal visits before 12 weeks." } : null; }],
    cycle: [period, () => { if (!g("lmp") || !cyc) return null; const c = cycleDays(g("lmp"), cyc); return { big: day(c.next), title: "Next period, about this day", text: `Most fertile from ${day(c.from)} to ${day(c.to)}. An estimate only: do not use it as contraception.` }; }],
    heart: [<Num label="Age" unit="years" {...f("age")} />, () => { if (!age) return null; const h = heartZones(age); return { big: `${h.moderate[0]}\u2013${h.moderate[1]}`, title: "beats a minute for a brisk walk", text: `Hard exercise: ${h.vigorous[0]} to ${h.vigorous[1]}. Highest expected: ${h.top}. Ask a doctor first if you have heart disease or take heart medicine.` }; }],
    energy: [<><Pick label="Sex" {...f("sex")} options={[["f", "Female"], ["m", "Male"]]} /><Num label="Age" unit="years" {...f("age")} />{body}<Pick label="How active are you?" {...f("level")} options={[["1.2", "Mostly sitting"], ["1.375", "Some walking"], ["1.55", "Active most days"], ["1.725", "Hard physical work"]]} /></>, () => (kg && cm && age ? { big: `${energy(g("sex"), kg, cm, age, Number(g("level"))).toLocaleString("en-GB")} kcal`, title: "a day keeps your weight steady", text: "An estimate. Not for pregnancy or breastfeeding, or for anyone who has had an eating disorder." } : null)],
  };
  const [fields, work] = made[id], a = work();
  return (
    <HealthShell path="/health-calculators" about="my health numbers" title="Know your numbers" lead="For adults. Nothing is saved or sent.">
      <div className={cn(wrap, "pb-10 pt-6 sm:pb-16")}>
        <div role="tablist" aria-label="Calculators" className="-mx-6 flex gap-2 overflow-x-auto px-6 pb-3 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">{CALCULATORS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={k === id} onClick={() => go(`#${k}`, { replace: true })} className={cn("h-12 shrink-0 rounded-lg px-6 text-base font-bold transition-colors", k === id ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] hover:bg-foreground/[0.1]")}>{l}</button>)}</div>
        <div role="tabpanel" className="mt-9 grid gap-8 lg:grid-cols-2 lg:gap-10">
          <div><h2 className="hx text-[1.35rem] leading-[1.08] sm:text-[1.75rem]">{question}</h2><div className="mt-6 grid content-start gap-6 sm:grid-cols-2">{fields}</div></div>
          <div aria-live="polite" className={cn("flex min-h-[20rem] flex-col justify-center rounded-xl px-5 py-8 text-white transition-colors sm:px-8", a?.tone ? TONES[a.tone] : "bg-[hsl(var(--ink))]")}>{a ? <><p className="hx text-[1.6rem] leading-[1.02] sm:text-[2.1rem]">{a.big}</p><p className="mt-4 text-lg font-bold">{a.title}</p><p className="mt-4 text-[1.0625rem] leading-relaxed text-white/90">{a.text}</p></> : <p className="hx text-[1.35rem] leading-tight text-white/80">Your answer appears here.</p>}</div>
        </div>
        <p className="mt-8 text-base text-foreground/55">Limits follow WHO, the NHS and the US CDC. Daily energy uses the Mifflin-St Jeor equation.</p>
      </div>
    </HealthShell>
  );
}
