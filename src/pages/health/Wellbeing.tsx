import { useEffect, useRef, useState } from "react";
import { Phone } from "lucide-react";
import HealthShell, { H2 } from "@/components/health/HealthShell";
import { ContactButtons } from "@/components/health/ContactBox";
import { ANSWERS, CHECKS, resultOf } from "@/health/wellbeing.js";
import { useSay } from "@/health/lang";
import { cn } from "@/lib/utils";

function CrisisLine() {
  const say = useSay();
  return (
    <section role="alert" className="mt-6 rounded-2xl bg-[#8f1d1d] px-5 py-6 text-white sm:px-8">
      <h3 className="font-serif text-2xl font-bold">{say(["Please talk to someone today", "Tafadhali zungumza na mtu leo"])}</h3>
      <p className="mt-2 text-lg leading-relaxed text-white/90">{say(["You said you have had thoughts of dying or hurting yourself. Many people have had them and got better with help. Tell someone you trust, and stay with them. If you may act on these thoughts, go to the nearest hospital now.", "Umesema umekuwa na mawazo ya kufa au kujiumiza. Wengi wamewahi kuwa nayo na wakapona kwa msaada. Mwambie mtu unayemwamini na ukae naye. Ukihisi unaweza kutekeleza mawazo haya, nenda hospitali iliyo karibu sasa."])}</p>
      <div className="mt-4 flex flex-wrap gap-2.5">{[["+254722178177", "Befrienders 0722 178 177"], ["1199", "1199"], ["999", "999"]].map(([n, l]) => <a key={n} href={`tel:${n}`} className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-5 text-base font-bold text-[#8f1d1d]"><Phone className="h-4 w-4" aria-hidden />{l}</a>)}</div>
    </section>
  );
}

function MoodCheck({ check }: { check: (typeof CHECKS)[number] }) {
  const say = useSay();
  const [given, setGiven] = useState<(number | undefined)[]>([]);
  const all = check.ask.every((_, i) => given[i] !== undefined);
  const res = resultOf(check, given.map((v) => v ?? 0));
  return (
    <div>
      <p className="text-[1.0625rem] text-foreground/80">{say(["Over the last 2 weeks, how often have you been bothered by this?", "Katika wiki 2 zilizopita, umesumbuliwa na haya mara ngapi?"])}</p>
      <ol className="mt-3 divide-y divide-border border-y border-border">{check.ask.map((q, i) => (
        <li key={q[0]} className="py-5"><p id={`${check.id}-${i}`} className="text-lg font-bold leading-snug">{i + 1}. {say(q)}</p>
          <div role="radiogroup" aria-labelledby={`${check.id}-${i}`} className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">{ANSWERS.map((a, v) => <button key={a[0]} type="button" role="radio" aria-checked={given[i] === v} onClick={() => setGiven((g) => { const n = [...g]; n[i] = v; return n; })} className={cn("min-h-12 rounded-xl border px-3 py-2 text-base font-semibold", given[i] === v ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-primary/60")}>{say(a)}</button>)}</div>
        </li>))}</ol>
      {res.urgent && <CrisisLine />}
      {all && (
        <section aria-live="polite" className="mt-6 rounded-2xl bg-[hsl(var(--ink))] px-5 py-6 text-white sm:px-8">
          <p className="text-base text-white/75">{say(["Your score", "Alama zako"])} ({check.tool})</p>
          <p className="font-serif text-4xl font-bold">{res.score} <span className="text-2xl text-white/70">/ {check.most}</span></p>
          <p className="mt-2 text-xl font-bold">{say(res.words)}</p>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-white/80">{say(["This is a screening tool used in clinics. It is not a diagnosis. Take the score with you if you see a health worker.", "Hiki ni kipimo cha awali kinachotumika kliniki. Si utambuzi wa ugonjwa. Beba alama hizi ukienda kumuona mhudumu wa afya."])}</p>
          <button type="button" onClick={() => setGiven([])} className="mt-4 h-11 rounded-full border border-white/35 px-5 text-base font-bold">{say(["Start again", "Anza tena"])}</button>
        </section>
      )}
    </div>
  );
}

const BREATH = [[4, ["Breathe in", "Vuta pumzi"]], [4, ["Hold", "Shikilia"]], [6, ["Breathe out", "Toa pumzi"]]] as const;
function Breathing() {
  const say = useSay();
  const [on, setOn] = useState(false), [step, setStep] = useState(0), [round, setRound] = useState(0);
  const timer = useRef(0);
  useEffect(() => {
    if (!on) return;
    timer.current = window.setTimeout(() => { if (step === 2) { if (round >= 9) { setOn(false); setRound(0); } else setRound((r) => r + 1); } setStep((s) => (s + 1) % 3); }, BREATH[step][0] * 1000);
    return () => window.clearTimeout(timer.current);
  }, [on, step, round]);
  return (
    <div className="flex flex-col items-center gap-6 rounded-2xl bg-muted/50 px-5 py-9 sm:flex-row sm:gap-12 sm:px-10">
      <div className="flex h-52 w-52 shrink-0 items-center justify-center"><div style={{ transform: `scale(${on && step < 2 ? 1 : 0.62})`, transitionDuration: `${on ? BREATH[step][0] : 1}s` }} className="h-52 w-52 rounded-full bg-primary/85 transition-transform ease-in-out motion-reduce:transition-none" /></div>
      <div className="text-center sm:text-left"><p aria-live="polite" className="font-serif text-3xl font-bold">{on ? say(BREATH[step][1]) : say(["Two minutes to calm down", "Dakika mbili za kutulia"])}</p><p className="mt-2 max-w-md text-[1.0625rem] leading-relaxed text-foreground/80">{on ? say([`Breath ${round + 1} of 10`, `Pumzi ${round + 1} kati ya 10`]) : say(["In for 4, hold for 4, out for 6. Slow breathing out tells the body that it is safe.", "Vuta kwa 4, shikilia kwa 4, toa kwa 6. Kutoa pumzi polepole huuambia mwili kuwa uko salama."])}</p><button type="button" onClick={() => { setOn((v) => !v); setStep(0); setRound(0); }} className="mt-5 h-12 rounded-full bg-primary px-7 text-base font-bold text-primary-foreground">{on ? say(["Stop", "Acha"]) : say(["Start", "Anza"])}</button></div>
    </div>
  );
}

const HABITS = [
  [["Sleep", "Usingizi"], ["Go to bed and get up at the same time, also before exams. Put the phone away an hour before.", "Lala na uamke saa ile ile, hata kabla ya mitihani. Weka simu mbali saa moja kabla."]],
  [["Move", "Fanya mazoezi"], ["Half an hour of walking most days lifts the mood in many people.", "Kutembea nusu saa siku nyingi huinua hisia za watu wengi."]],
  [["Talk", "Zungumza"], ["Tell one person how you really are. A friend, a parent, a mentor or a religious leader.", "Mwambie mtu mmoja hali yako ya kweli. Rafiki, mzazi, mlezi au kiongozi wa dini."]],
  [["One small thing", "Jambo moja dogo"], ["Write down the smallest next step of what worries you, and do only that today.", "Andika hatua ndogo inayofuata ya kinachokusumbua, na ufanye hiyo tu leo."]],
  [["Alcohol and drugs", "Pombe na dawa za kulevya"], ["They calm for an hour and make the next day harder. Ask for help to stop.", "Hutuliza kwa saa moja na kufanya kesho kuwa ngumu zaidi. Omba msaada wa kuacha."]],
] as const;

export default function Wellbeing() {
  const say = useSay();
  const [which, setWhich] = useState(CHECKS[0].id);
  return (
    <HealthShell path="/wellbeing" about="mental health" contact={false} title={["Mind and mood", "Afya ya akili"]} lead={["A private two-minute check, a breathing exercise, and people who will listen. Nothing you tick is saved or sent.", "Kipimo cha siri cha dakika mbili, zoezi la kupumua, na watu watakaokusikiliza. Hakuna unachochagua kinachohifadhiwa au kutumwa."]}>
      <div role="tablist" aria-label={say(["Which check", "Kipimo gani"])} className="mb-5 flex gap-7 border-b border-border">{CHECKS.map((c) => <button key={c.id} type="button" role="tab" aria-selected={which === c.id} onClick={() => setWhich(c.id)} className={cn("-mb-px border-b-4 pb-2.5 font-serif text-[1.45rem] font-bold sm:text-3xl", which === c.id ? "border-primary" : "border-transparent text-foreground/45 hover:text-foreground")}>{say(c.name)}</button>)}</div>
      {CHECKS.filter((c) => c.id === which).map((c) => <MoodCheck key={c.id} check={c} />)}
      <H2 id="breathe">{say(["Breathe", "Pumua"])}</H2><div className="mt-4"><Breathing /></div>
      <H2>{say(["Small things that help", "Mambo madogo yanayosaidia"])}</H2>
      <dl className="mt-3 divide-y divide-border border-y border-border">{HABITS.map(([h, t]) => <div key={h[0]} className="py-4 sm:grid sm:grid-cols-[12rem_1fr] sm:gap-6"><dt className="text-lg font-bold">{say(h)}</dt><dd className="mt-1 text-[1.0625rem] leading-relaxed text-foreground/85 sm:mt-0">{say(t)}</dd></div>)}</dl>
      <H2 id="talk">{say(["Someone to talk to", "Mtu wa kuzungumza naye"])}</H2>
      <p className="mt-3 max-w-3xl text-[1.0625rem] leading-relaxed">{say(["For counselling, call Befrienders Kenya (0722 178 177), ask at your university's counselling office, or see a clinic. Our student consultant can listen and help you find the right place, but is not a counsellor or doctor.", "Kwa ushauri nasaha, piga Befrienders Kenya (0722 178 177), uliza ofisi ya ushauri ya chuo chako, au nenda kliniki. Mshauri wetu mwanafunzi anaweza kukusikiliza na kukuelekeza, lakini si mshauri nasaha wala daktari."])}</p>
      <div className="mt-5"><ContactButtons text={say(["Hello, I found you on OmpathStudy. I would like to talk to someone.", "Habari, nimekupata kwenye OmpathStudy. Ningependa kuzungumza na mtu."])} /></div>
      <p className="mt-8 text-base text-muted-foreground">{say(["PHQ-9 and GAD-7 were developed by Drs Robert L. Spitzer, Janet B.W. Williams, Kurt Kroenke and colleagues.", "PHQ-9 na GAD-7 zilitungwa na Madaktari Robert L. Spitzer, Janet B.W. Williams, Kurt Kroenke na wenzao. Tafsiri ya Kiswahili ni yetu na haijathibitishwa rasmi."])}</p>
    </HealthShell>
  );
}
