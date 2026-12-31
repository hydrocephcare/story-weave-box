import { useState, type ReactNode } from "react";
import HealthShell, { H2 } from "@/components/health/HealthShell";
import { bmi, cycleDays, energy, heartZones, mgToMmol, pregnancy, pressure, sugar } from "@/health/numbers.js";
import { useLang, useSay } from "@/health/lang";
import { cn } from "@/lib/utils";

type Pair = readonly [string, string];
const TONES = { good: "bg-[#14532d]", watch: "bg-[#8a5a00]", bad: "bg-[#8f1d1d]" } as const;
const BMI: Record<string, [keyof typeof TONES, Pair]> = { under: ["watch", ["Below the healthy range", "Chini ya kiwango cha afya"]], healthy: ["good", ["In the healthy range", "Ndani ya kiwango cha afya"]], over: ["watch", ["Above the healthy range", "Juu ya kiwango cha afya"]], obese: ["bad", ["Far above the healthy range: talk to a health worker", "Juu sana ya kiwango cha afya: zungumza na mhudumu wa afya"]] };
const BP: Record<string, [keyof typeof TONES, Pair, Pair]> = {
  low: ["watch", ["Low", "Chini"], ["Normal for some people. See a health worker if you feel dizzy or faint.", "Kawaida kwa baadhi ya watu. Muone mhudumu wa afya ukihisi kizunguzungu au kuzimia."]],
  normal: ["good", ["Normal", "Kawaida"], ["Check again once a year.", "Pima tena mara moja kwa mwaka."]],
  raised: ["watch", ["A little raised", "Imepanda kidogo"], ["Not yet high blood pressure. Less salt, more walking, and check again within 3 months.", "Bado si shinikizo la juu. Punguza chumvi, tembea zaidi, na upime tena ndani ya miezi 3."]],
  high: ["bad", ["High", "Juu"], ["Measure again on two other days and see a health worker, even if you feel well.", "Pima tena siku nyingine mbili na umuone mhudumu wa afya, hata ukijisikia vizuri."]],
  crisis: ["bad", ["Dangerously high", "Juu kwa kiwango cha hatari"], ["Rest 5 minutes and measure again. Still this high: go to hospital today. With chest pain, headache, blurred sight, weakness or trouble breathing: go now.", "Pumzika dakika 5 na upime tena. Bado juu: nenda hospitali leo. Ukiwa na maumivu ya kifua, kichwa, kuona ukungu, udhaifu au kupumua kwa shida: nenda sasa."]],
};
const SUGAR: Record<string, [keyof typeof TONES, Pair, Pair]> = {
  low: ["bad", ["Low", "Chini"], ["Take sugar, juice or a sweet drink now and check again in 15 minutes. Too sleepy to swallow: hospital at once.", "Kula sukari, juisi au kinywaji kitamu sasa na upime tena baada ya dakika 15. Akishindwa kumeza: hospitali mara moja."]],
  normal: ["good", ["Normal", "Kawaida"], ["In the usual range for this time.", "Ndani ya kiwango cha kawaida kwa wakati huu."]],
  raised: ["watch", ["Higher than normal", "Juu ya kawaida"], ["May be early diabetes. Ask a clinic for a proper test.", "Huenda ni mwanzo wa kisukari. Omba kipimo kamili kliniki."]],
  diabetes: ["bad", ["In the range of diabetes", "Kwenye kiwango cha kisukari"], ["See a health worker this week for a second test. With vomiting, great thirst or deep breathing: go today.", "Muone mhudumu wa afya wiki hii kwa kipimo cha pili. Ukiwa na kutapika, kiu kali au kupumua kwa nguvu: nenda leo."]],
};
const today = () => new Date().toLocaleDateString("en-CA");
const box = "mt-1.5 h-12 w-full rounded-xl border border-border bg-card px-4 text-base font-normal outline-none focus:border-primary";
const num = (s: string, lo: number, hi: number) => { const v = Number(s); return s !== "" && v >= lo && v <= hi ? v : null; };

function Num({ label, unit, value, set, max }: { label: Pair; unit?: string; value: string; set: (v: string) => void; max?: number }) {
  const say = useSay();
  return <label className="block min-w-0 text-base font-bold">{say(label)}{unit && <span className="font-normal text-muted-foreground"> ({unit})</span>}<input type="number" inputMode="decimal" min={0} max={max} value={value} onChange={(e) => set(e.target.value)} className={box} /></label>;
}
function Pick({ label, value, set, options }: { label: Pair; value: string; set: (v: string) => void; options: [string, Pair][] }) {
  const say = useSay();
  return <label className="block min-w-0 text-base font-bold">{say(label)}<select value={value} onChange={(e) => set(e.target.value)} className={box}>{options.map(([k, l]) => <option key={k} value={k}>{say(l)}</option>)}</select></label>;
}
function Day({ label, value, set }: { label: Pair; value: string; set: (v: string) => void }) {
  const say = useSay();
  return <label className="block min-w-0 text-base font-bold">{say(label)}<input type="date" max={today()} value={value} onChange={(e) => set(e.target.value)} className={box} /></label>;
}
function Result({ tone = "ink", big, title, children }: { tone?: keyof typeof TONES | "ink"; big?: string; title: string; children?: ReactNode }) {
  return <div aria-live="polite" className={cn("flex flex-col justify-center rounded-2xl px-6 py-6 text-white", tone === "ink" ? "bg-[hsl(var(--ink))]" : TONES[tone])}>{big && <p className="font-serif text-[2.6rem] font-bold leading-none">{big}</p>}<p className={cn("text-xl font-bold", big && "mt-2")}>{title}</p>{children && <div className="mt-2 text-[1.0625rem] leading-relaxed text-white/90">{children}</div>}</div>;
}
function Empty() { const say = useSay(); return <div className="flex items-center justify-center rounded-2xl border border-dashed border-border px-6 py-10 text-center text-base text-muted-foreground">{say(["Fill in the numbers to see the result.", "Jaza namba kuona matokeo."])}</div>; }
const Row = ({ children }: { children: ReactNode }) => <div className="mt-5 grid gap-6 lg:grid-cols-2 lg:gap-10">{children}</div>;
const Fields = ({ children }: { children: ReactNode }) => <div className="grid content-start gap-4 sm:grid-cols-2">{children}</div>;

export const CALCULATORS: [string, Pair][] = [["bmi", ["Weight (BMI)", "Uzito (BMI)"]], ["pressure", ["Blood pressure", "Shinikizo la damu"]], ["sugar", ["Blood sugar", "Sukari ya damu"]], ["pregnancy", ["Due date", "Tarehe ya kujifungua"]], ["cycle", ["Period and fertile days", "Hedhi na siku za rutuba"]], ["heart", ["Exercise heart rate", "Mapigo ya moyo ya mazoezi"]], ["energy", ["Daily energy", "Nishati ya kila siku"]]];

export default function HealthCalculators() {
  const say = useSay(), lang = useLang();
  const [v, setV] = useState<Record<string, string>>({ cycle: "28", when: "fasting", unit: "mmol", sex: "f", level: "1.375" });
  const set = (k: string) => (x: string) => setV((s) => ({ ...s, [k]: x }));
  const g = (k: string) => v[k] ?? "";
  const kg = num(g("kg"), 25, 350), cm = num(g("cm"), 120, 230), top = num(g("top"), 50, 280), low = num(g("low"), 30, 180), raw = num(g("sugar"), 0.5, 900), age = num(g("age"), 18, 100), cyc = num(g("cycle"), 21, 40);
  const mmol = raw === null ? null : g("unit") === "mg" ? mgToMmol(raw) : raw <= 60 ? raw : null;
  const day = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString(lang === "sw" ? "sw-KE" : "en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  const b = kg && cm ? bmi(kg, cm) : null, p = top && low && top > low ? BP[pressure(top, low)] : null, s = mmol !== null ? SUGAR[sugar(mmol, g("when"))] : null;
  const preg = g("lmp") && cyc ? pregnancy(g("lmp"), cyc, today()) : null, c = g("lmp") && cyc ? cycleDays(g("lmp"), cyc) : null, h = age ? heartZones(age) : null, e = kg && cm && age ? energy(g("sex"), kg, cm, age, Number(g("level"))) : null;
  return (
    <HealthShell path="/health-calculators" about="my health numbers" title={["Health calculators", "Vikokotoo vya afya"]} lead={["Put in your numbers and see what they mean, in plain words. For adults. Nothing is saved or sent.", "Weka namba zako na uone maana yake, kwa maneno rahisi. Kwa watu wazima. Hakuna kinachohifadhiwa au kutumwa."]}>
      <nav aria-label={say(["Calculators", "Vikokotoo"])} className="flex flex-wrap gap-2.5">{CALCULATORS.map(([id, n]) => <a key={id} href={`#${id}`} className="rounded-full bg-muted px-4 py-2 text-base font-bold hover:text-primary">{say(n)}</a>)}</nav>

      <H2 id="bmi">{say(CALCULATORS[0][1])}</H2>
      <Row><Fields><Num label={["Weight", "Uzito"]} unit="kg" value={g("kg")} set={set("kg")} /><Num label={["Height", "Urefu"]} unit="cm" value={g("cm")} set={set("cm")} /></Fields>
        {b ? <Result tone={BMI[b.band][0]} big={b.value.toFixed(1)} title={say(BMI[b.band][1])}>{say([`A healthy weight for your height is ${b.from} to ${b.to} kg. Not for pregnancy, or for people with a lot of muscle.`, `Uzito wa afya kwa urefu wako ni kilo ${b.from} hadi ${b.to}. Si kwa wajawazito au wenye misuli mingi.`])}</Result> : <Empty />}</Row>

      <H2 id="pressure">{say(CALCULATORS[1][1])}</H2>
      <Row><Fields><Num label={["Upper number", "Namba ya juu"]} unit="mmHg" value={g("top")} set={set("top")} /><Num label={["Lower number", "Namba ya chini"]} unit="mmHg" value={g("low")} set={set("low")} /></Fields>
        {p ? <Result tone={p[0]} big={`${top}/${low}`} title={say(p[1])}>{say(p[2])} {say(["In pregnancy, 140/90 or more needs a clinic the same day.", "Kwa mjamzito, 140/90 au zaidi inahitaji kliniki siku hiyo hiyo."])}</Result> : <Empty />}</Row>

      <H2 id="sugar">{say(CALCULATORS[2][1])}</H2>
      <Row><Fields><Num label={["Blood sugar", "Sukari ya damu"]} unit={g("unit") === "mg" ? "mg/dL" : "mmol/L"} value={g("sugar")} set={set("sugar")} /><Pick label={["Unit", "Kipimo"]} value={g("unit")} set={set("unit")} options={[["mmol", ["mmol/L (Kenya)", "mmol/L (Kenya)"]], ["mg", ["mg/dL", "mg/dL"]]]} /><Pick label={["When was it taken?", "Ilipimwa lini?"]} value={g("when")} set={set("when")} options={[["fasting", ["Before eating (8 hours)", "Kabla ya kula (saa 8)"]], ["random", ["2 hours after a meal, or any time", "Saa 2 baada ya kula, au wakati wowote"]]]} /></Fields>
        {s ? <Result tone={s[0]} big={`${mmol} mmol/L`} title={say(s[1])}>{say(s[2])}</Result> : <Empty />}</Row>

      <H2 id="pregnancy">{say(CALCULATORS[3][1])}</H2>
      <Row><Fields><Day label={["First day of your last period", "Siku ya kwanza ya hedhi ya mwisho"]} value={g("lmp")} set={set("lmp")} /><Num label={["Length of your cycle", "Urefu wa mzunguko wako"]} unit={say(["days", "siku"])} value={g("cycle")} set={set("cycle")} /></Fields>
        {preg?.ok ? <Result big={day(preg.due)} title={say([`${preg.weeks} weeks and ${preg.days} days along`, `Wiki ${preg.weeks} na siku ${preg.days}`])}>{say(["Most babies come within two weeks of this day. An early scan is more exact. Start antenatal visits before 12 weeks.", "Watoto wengi huzaliwa ndani ya wiki mbili za siku hii. Skani ya mapema ni sahihi zaidi. Anza kliniki kabla ya wiki 12."])}</Result> : <Empty />}</Row>

      <H2 id="cycle">{say(CALCULATORS[4][1])}</H2>
      <Row><Fields><Day label={["First day of your last period", "Siku ya kwanza ya hedhi ya mwisho"]} value={g("lmp")} set={set("lmp")} /><Num label={["Length of your cycle", "Urefu wa mzunguko wako"]} unit={say(["days", "siku"])} value={g("cycle")} set={set("cycle")} /></Fields>
        {c ? <Result title={say([`Next period about ${day(c.next)}`, `Hedhi ijayo takriban ${day(c.next)}`])}>{say([`Most fertile from ${day(c.from)} to ${day(c.to)}. An estimate only: do not use it as contraception.`, `Siku za rutuba zaidi ni ${day(c.from)} hadi ${day(c.to)}. Ni makadirio tu: usitumie kama njia ya kupanga uzazi.`])}</Result> : <Empty />}</Row>

      <H2 id="heart">{say(CALCULATORS[5][1])}</H2>
      <Row><Fields><Num label={["Age", "Umri"]} unit={say(["years", "miaka"])} value={g("age")} set={set("age")} /></Fields>
        {h ? <Result big={`${h.moderate[0]}\u2013${h.moderate[1]}`} title={say(["beats a minute for a brisk walk", "mapigo kwa dakika kwa matembezi ya haraka"])}>{say([`Hard exercise: ${h.vigorous[0]} to ${h.vigorous[1]}. Highest expected: ${h.top}. Ask a doctor first if you have heart disease or take heart medicine.`, `Mazoezi makali: ${h.vigorous[0]} hadi ${h.vigorous[1]}. Kiwango cha juu: ${h.top}. Muulize daktari kwanza ikiwa una ugonjwa wa moyo au unatumia dawa za moyo.`])}</Result> : <Empty />}</Row>

      <H2 id="energy">{say(CALCULATORS[6][1])}</H2>
      <Row><Fields><Pick label={["Sex", "Jinsia"]} value={g("sex")} set={set("sex")} options={[["f", ["Female", "Mwanamke"]], ["m", ["Male", "Mwanaume"]]]} /><Num label={["Age", "Umri"]} unit={say(["years", "miaka"])} value={g("age")} set={set("age")} /><Num label={["Weight", "Uzito"]} unit="kg" value={g("kg")} set={set("kg")} /><Num label={["Height", "Urefu"]} unit="cm" value={g("cm")} set={set("cm")} /><Pick label={["How active are you?", "Unafanya kazi ya nguvu kiasi gani?"]} value={g("level")} set={set("level")} options={[["1.2", ["Mostly sitting", "Nakaa muda mwingi"]], ["1.375", ["Some walking", "Natembea kiasi"]], ["1.55", ["Active most days", "Nina shughuli siku nyingi"]], ["1.725", ["Hard physical work", "Kazi nzito ya mwili"]]]} /></Fields>
        {e ? <Result big={`${e.toLocaleString("en-KE")} kcal`} title={say(["a day keeps your weight steady", "kwa siku huweka uzito wako ulivyo"])}>{say(["An estimate. Not for pregnancy or breastfeeding, or for anyone who has had an eating disorder.", "Ni makadirio. Si kwa wajawazito, wanaonyonyesha, au aliyewahi kuwa na tatizo la ulaji."])}</Result> : <Empty />}</Row>
      <p className="mt-10 text-base text-muted-foreground">{say(["Limits follow WHO, the NHS and the US CDC. Daily energy uses the Mifflin-St Jeor equation.", "Viwango vinafuata WHO, NHS na CDC ya Marekani. Nishati ya kila siku hutumia fomula ya Mifflin-St Jeor."])}</p>
    </HealthShell>
  );
}
