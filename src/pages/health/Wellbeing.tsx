import { useEffect, useRef, useState } from "react";
import { ExternalLink, Phone } from "lucide-react";
import HealthShell, { Part, button, quiet, solid, wrap } from "@/components/health/HealthShell";
import { ContactButtons } from "@/components/health/ContactBox";
import { FIND_LISTENER } from "@/health/countries.js";
import { listenerOf, useCountry } from "@/health/country";
import { ANSWERS, CHECKS, resultOf } from "@/health/wellbeing.js";
import { cn } from "@/lib/utils";

function CrisisLine() {
  const c = useCountry(), listener = listenerOf(c), pill = cn(button, "bg-white text-[#a32620]");
  return (
    <section role="alert" className="rounded-xl bg-[#a32620] px-5 py-6 text-white sm:px-8 sm:py-8">
      <h3 className="hx text-[1.35rem] leading-tight">Please talk to someone today</h3>
      <p className="mt-4 max-w-2xl text-[1.0625rem] leading-relaxed text-white/95">You said you have had thoughts of dying or hurting yourself. Many people have had them and got better with help. Tell someone you trust, and stay with them. If you may act on these thoughts, go to the nearest hospital now.</p>
      <div className="mt-5 flex flex-wrap gap-3">{listener ? <a href={`tel:${listener[1]}`} className={pill}><Phone className="h-5 w-5" aria-hidden />{listener[0]}: {listener[2]}</a> : <a href={FIND_LISTENER} target="_blank" rel="noopener noreferrer" className={pill}>Find a free line in your country<ExternalLink className="h-5 w-5" aria-hidden /></a>}<a href={`tel:${c.ambulance}`} className={pill}><Phone className="h-5 w-5" aria-hidden />{c.ambulance}</a></div>
    </section>
  );
}

/** One question at a time. The answer moves on to the next question by itself. */
function MoodCheck({ check, leave }: { check: (typeof CHECKS)[number]; leave: () => void }) {
  const [given, setGiven] = useState<number[]>([]);
  const at = given.length, done = at >= check.ask.length, res = resultOf(check, given), head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { head.current?.focus({ preventScroll: true }); }, [at]);
  if (done) return (
    <div className="max-w-4xl space-y-5">
      {res.urgent && <CrisisLine />}
      <section aria-live="polite"><p className="text-[1.0625rem] text-foreground/65">{check.name[0]} ({check.tool})</p><p className="hx mt-2 text-[2.1rem] leading-none sm:text-[2.1rem]">{res.score}<span className="text-[1.35rem] text-foreground/45"> of {check.most}</span></p><h2 ref={head} tabIndex={-1} className="hx mt-6 text-[1.35rem] leading-tight outline-none sm:text-[1.6rem]">{res.words[0]}</h2><p className="mt-5 max-w-2xl text-[1.0625rem] leading-relaxed text-foreground/70">This is a screening tool used in clinics, not a diagnosis. Take the score with you if you see a health worker.</p></section>
      <div className="flex flex-wrap gap-3"><button type="button" onClick={leave} className={solid}>Done</button><button type="button" onClick={() => setGiven([])} className={quiet}>Start again</button></div>
    </div>
  );
  return (
    <div className="max-w-4xl">
      <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={check.ask.length} aria-valuenow={at} className="h-1.5 overflow-hidden rounded-lg bg-foreground/10"><div style={{ width: `${(at / check.ask.length) * 100}%` }} className="h-full rounded-lg bg-primary transition-[width] duration-300" /></div>
      <p className="mt-6 text-base text-foreground/65">In the last 2 weeks, how often have you been bothered by this?</p>
      <h2 ref={head} tabIndex={-1} className="hx mt-3 min-h-[7rem] text-[1.35rem] leading-[1.12] outline-none sm:text-[1.75rem]">{check.ask[at][0]}</h2>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">{ANSWERS.map((a, v) => <button key={`${at}-${a[0]}`} type="button" onClick={() => setGiven((g) => [...g, v])} className="h-12 rounded-xl bg-background px-5 text-left text-[1.0625rem] font-bold transition-colors hover:bg-primary hover:text-primary-foreground">{a[0]}</button>)}</div>
      <button type="button" onClick={() => (at ? setGiven((g) => g.slice(0, -1)) : leave())} className="mt-5 text-base font-bold text-primary">Back</button>
    </div>
  );
}

const BREATH = [[4, "Breathe in"], [4, "Hold"], [6, "Breathe out"]] as const;
function Breathing() {
  const [on, setOn] = useState(false), [step, setStep] = useState(0), [round, setRound] = useState(0);
  const timer = useRef(0);
  useEffect(() => {
    if (!on) return;
    timer.current = window.setTimeout(() => { if (step === 2) { if (round >= 9) { setOn(false); setRound(0); } else setRound((r) => r + 1); } setStep((s) => (s + 1) % 3); }, BREATH[step][0] * 1000);
    return () => window.clearTimeout(timer.current);
  }, [on, step, round]);
  return (
    <section id="breathe" className={cn(wrap, "scroll-mt-20 pt-3 sm:pt-4")}><div className="grid items-center gap-9 rounded-3xl bg-[#0d5c55] px-6 py-9 text-white sm:px-9 lg:grid-cols-2">
      <div><h2 aria-live="polite" className="hx text-[1.6rem] leading-[1.05] sm:text-[2.1rem]">{on ? BREATH[step][1] : "Two minutes to calm down"}</h2><p className="mt-5 max-w-md text-[1.0625rem] leading-relaxed text-white/75">{on ? `Breath ${round + 1} of 10` : "In for 4, hold for 4, out for 6. Slow breathing out tells the body that it is safe."}</p><button type="button" onClick={() => { setOn((v) => !v); setStep(0); setRound(0); }} className={cn(button, "mt-6 h-12 bg-white px-7 text-[1.0625rem] text-[hsl(var(--ink))]")}>{on ? "Stop" : "Start"}</button></div>
      <div className="flex justify-center"><div className="flex h-64 w-64 items-center justify-center rounded-full bg-white/[0.08] sm:h-72 sm:w-72"><div style={{ transform: `scale(${on && step < 2 ? 1 : 0.5})`, transitionDuration: `${on ? BREATH[step][0] : 1}s` }} className="h-full w-full rounded-full bg-gradient-to-br from-[#a7f3e4] to-[#3cc4b2] transition-transform ease-in-out motion-reduce:transition-none" /></div></div>
    </div></section>
  );
}

const HABITS = [
  ["Sleep", "Go to bed and get up at the same time, also before exams. Put the phone away an hour before."],
  ["Move", "Half an hour of walking most days lifts the mood in many people."],
  ["Talk", "Tell one person how you really are. A friend, a parent, a mentor or a religious leader."],
  ["One small thing", "Write down the smallest next step of what worries you, and do only that today."],
  ["Alcohol and drugs", "They calm for an hour and make the next day harder. Ask for help to stop."],
];

export default function Wellbeing() {
  const [which, setWhich] = useState(""), check = CHECKS.find((c) => c.id === which), c = useCountry(), listener = listenerOf(c);
  return (
    <HealthShell path="/wellbeing" about="mental health" contact={false} title={check ? check.name[0] : "How are you, really?"} lead={check ? undefined : "A private two-minute check. Nothing you choose is saved or sent."} hero={check ? <MoodCheck key={check.id} check={check} leave={() => setWhich("")} />
      : <div className="flex flex-wrap gap-3">{CHECKS.map((x) => <button key={x.id} type="button" onClick={() => setWhich(x.id)} className={cn(solid, "h-12 px-6 text-[1.0625rem]")}>{x.name[0]}</button>)}<a href="#breathe" className={cn(quiet, "h-12 px-6 text-[1.0625rem]")}>Just breathe</a></div>}>
      <Breathing />
      <Part title="Small things that help"><dl className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">{HABITS.map(([h, t]) => <div key={h}><dt className="hx text-[1.2rem] leading-tight">{h}</dt><dd className="mt-3 text-[1.0625rem] leading-relaxed text-foreground/70">{t}</dd></div>)}</dl></Part>
      <Part soft id="talk" title="Someone to talk to" lead="A free helpline, your university's counselling office or a clinic can help. Our student consultant can listen and help you find the right place, but is not a counsellor or a doctor.">
        <div className="flex flex-wrap gap-3">{listener && <a href={`tel:${listener[1]}`} className={solid}><Phone className="h-5 w-5" aria-hidden />{listener[0]}: {listener[2]}</a>}<a href={FIND_LISTENER} target="_blank" rel="noopener noreferrer" className={listener ? quiet : solid}>Free helplines by country<ExternalLink className="h-5 w-5" aria-hidden /></a></div>
        <div className="mt-6"><ContactButtons text="Hello, I found you on OmpathStudy. I would like to talk to someone." /></div>
        <p className="mt-9 text-base text-foreground/55">PHQ-9 and GAD-7 were developed by Drs Robert L. Spitzer, Janet B.W. Williams, Kurt Kroenke and colleagues.</p>
      </Part>
    </HealthShell>
  );
}
