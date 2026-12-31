import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import HealthShell, { H2 } from "@/components/health/HealthShell";
import { LABS as LIST, LAB_GROUPS, rangeIn, rangeText, readLab } from "@/health/labs.js";
import { useSay } from "@/health/lang";
import { cn } from "@/lib/utils";

type Pair = readonly [string, string];
type Lab = { id: string; group: string; name: Pair; unit: string; other?: [string, number]; f: number[]; m: number[]; what: Pair; low: Pair | null; high: Pair | null };
const LABS = LIST as unknown as Lab[], GROUPS = Object.entries(LAB_GROUPS) as unknown as [string, Pair][];
const field = "mt-1.5 h-14 w-full rounded-xl border border-border bg-card px-4 text-lg font-normal outline-none focus:border-primary";
const number = (s: string) => { const v = Number(s.replace(",", ".")); return s.trim() !== "" && Number.isFinite(v) && v >= 0 ? v : null; };

/** A laboratory report in plain words: choose the test, type the number, read what it means. */
export default function LabResults() {
  const say = useSay(), [params, setParams] = useSearchParams();
  const lab = LABS.find((l) => l.id === params.get("test")) ?? LABS[0];
  const [sex, setSex] = useState("f"), [typed, setTyped] = useState(""), [lo, setLo] = useState(""), [hi, setHi] = useState(""), [other, setOther] = useState(false);
  const unit = other && lab.other ? lab.other[0] : lab.unit;
  const value = number(typed), a = number(lo), b = number(hi), r = value === null ? null : readLab(lab, value, sex, a !== null && b !== null ? [a, b] : null, unit), own = a !== null && b !== null && b > a ? [a, b] : null;
  const choose = (id: string) => { setParams({ test: id }, { replace: true }); setOther(false); setTyped(""); setLo(""); setHi(""); };
  const differs = lab.f.join() !== lab.m.join(), why = r?.state === "low" ? lab.low : r?.state === "high" ? lab.high : null;
  return (
    <HealthShell path="/lab-results" about="a laboratory result" title={["Understand your test results", "Elewa matokeo ya vipimo vyako"]} lead={["Take the paper from the laboratory, choose the test and type the number. For adults who are not pregnant. Nothing is saved or sent.", "Chukua karatasi ya maabara, chagua kipimo na uandike namba. Kwa watu wazima wasio na ujauzito. Hakuna kinachohifadhiwa au kutumwa."]}>
      <div className="grid gap-7 lg:grid-cols-2 lg:gap-12">
        <div className="grid content-start gap-5 sm:grid-cols-2">
          <label className="block text-base font-bold sm:col-span-2">{say(["Test", "Kipimo"])}<select value={lab.id} onChange={(e) => choose(e.target.value)} className={field}>{GROUPS.map(([g, n]) => <optgroup key={g} label={say(n)}>{LABS.filter((l) => l.group === g).map((l) => <option key={l.id} value={l.id}>{say(l.name)}</option>)}</optgroup>)}</select></label>
          <label className="block text-base font-bold">{say(["Your number", "Namba yako"])}{!lab.other && <span className="font-normal text-muted-foreground"> ({lab.unit})</span>}<input inputMode="decimal" value={typed} onChange={(e) => setTyped(e.target.value)} className={field} /></label>
          {lab.other && <label className="block text-base font-bold">{say(["Unit on your paper", "Kipimo kwenye karatasi yako"])}<select value={unit} onChange={(e) => setOther(e.target.value !== lab.unit)} className={field}><option>{lab.unit}</option><option>{lab.other[0]}</option></select></label>}
          {differs && <label className="block text-base font-bold">{say(["Woman or man", "Mwanamke au mwanaume"])}<select value={sex} onChange={(e) => setSex(e.target.value)} className={field}><option value="f">{say(["Woman", "Mwanamke"])}</option><option value="m">{say(["Man", "Mwanaume"])}</option></select></label>}
          <fieldset className="sm:col-span-2"><legend className="text-base font-bold">{say(["Range printed on your paper, if there is one", "Kiwango kilichoandikwa kwenye karatasi yako, kama kipo"])}</legend><div className="flex items-center gap-3"><input aria-label={say(["From", "Kutoka"])} inputMode="decimal" value={lo} onChange={(e) => setLo(e.target.value)} className={field} /><span>{say(["to", "hadi"])}</span><input aria-label={say(["To", "Hadi"])} inputMode="decimal" value={hi} onChange={(e) => setHi(e.target.value)} className={field} /></div></fieldset>
        </div>
        <div aria-live="polite" className={cn("rounded-2xl px-6 py-7 text-white sm:px-8", !r ? "bg-[hsl(var(--ink))]" : r.state === "normal" ? "bg-[#14532d]" : r.now ? "bg-[#8f1d1d]" : "bg-[#8a5a00]")}>
          <p className="text-lg font-bold text-white/85">{say(lab.name)}</p>
          {r ? <p className="mt-1 font-serif text-[2.2rem] font-bold leading-tight">{r.state === "normal" ? say(["In the usual range", "Ndani ya kiwango cha kawaida"]) : r.state === "low" ? say(["Below the usual range", "Chini ya kiwango cha kawaida"]) : say(["Above the usual range", "Juu ya kiwango cha kawaida"])}</p> : <p className="mt-1 font-serif text-[1.7rem] font-bold leading-snug">{say(lab.what)}</p>}
          <p className="mt-2 text-lg">{say(["Usual range", "Kiwango cha kawaida"])}: {say(rangeText(own ?? rangeIn(lab, sex, unit)))} {unit}</p>
          {r?.now && <p className="mt-4 rounded-lg bg-white px-4 py-3 text-lg font-bold text-[#8f1d1d]">{say(["This is far from normal. See a doctor today, and at once if you feel ill.", "Hii iko mbali na kawaida. Muone daktari leo, na mara moja ukihisi mgonjwa."])}</p>}
          {r && <p className="mt-4 text-[1.125rem] leading-relaxed">{r.state === "normal" ? say(lab.what) : say(why ?? ["This is seldom a problem. Show the paper to the person who asked for the test.", "Hii mara chache ni tatizo. Onyesha karatasi kwa aliyeomba kipimo."])}</p>}
        </div>
      </div>
      <H2>{say(["Before you worry about one number", "Kabla ya kuogopa namba moja"])}</H2>
      <ul className="mt-3 max-w-3xl space-y-3 text-[1.125rem] leading-relaxed">{([["One healthy person in twenty is a little outside the usual range.", "Mtu mmoja mwenye afya kati ya ishirini huwa nje kidogo ya kiwango."], ["Children, pregnant women and older people have other ranges.", "Watoto, wajawazito na wazee wana viwango tofauti."], ["Do not start or stop a medicine because of a number. Take the paper to the person who asked for the test.", "Usianze wala kuacha dawa kwa sababu ya namba. Peleka karatasi kwa aliyeomba kipimo."]] as [string, string][]).map((t) => <li key={t[0]} className="flex gap-3"><span className="mt-[0.7rem] h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />{say(t)}</li>)}</ul>
      <H2>{say(["All tests", "Vipimo vyote"])}</H2>
      <div className="mt-4 gap-x-12 sm:columns-2">{GROUPS.map(([g, n]) => <section key={g} className="mb-7 break-inside-avoid"><h3 className="border-b-2 border-foreground pb-1.5 text-lg font-bold">{say(n)}</h3><ul>{LABS.filter((l) => l.group === g).map((l) => <li key={l.id} className="border-b border-border"><Link to={`/lab-results?test=${l.id}`} onClick={() => { choose(l.id); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex items-baseline justify-between gap-4 py-2.5 hover:text-primary"><span className="font-semibold">{say(l.name)}</span><span className="text-right text-base text-muted-foreground">{say(rangeText(l.f))} {l.unit}</span></Link></li>)}</ul></section>)}</div>
      <p className="text-base text-muted-foreground">{say(["Where women and men differ, the list shows the range for women.", "Pale wanawake na wanaume wanapotofautiana, orodha inaonyesha kiwango cha wanawake."])}</p>
    </HealthShell>
  );
}
