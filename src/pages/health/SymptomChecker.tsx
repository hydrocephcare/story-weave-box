import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import HealthShell, { EmergencyBar, Part, button, quiet, solid, wrap } from "@/components/health/HealthShell";
import { whatsapp } from "@/health/contact.js";
import { listenerOf, useCountry } from "@/health/country";
import { FIND_LISTENER } from "@/health/countries.js";
import { SYMPTOMS, summaryOf, urgency } from "@/health/triage.js";
import { QUESTIONS_CATEGORY, newsPath, useNews } from "@/lib/news";
import { cn } from "@/lib/utils";

const VERDICT = {
  now: { tone: "bg-[#a32620]", title: "Go to hospital now", text: "You chose a danger sign. Go to the nearest hospital or call an ambulance. Do not drive yourself." },
  today: { tone: "bg-[#8a5a00]", title: "See a health worker today", text: "This needs to be checked today at a clinic or health centre." },
  home: { tone: "bg-[#0f5c46]", title: "You can start with care at home", text: "You chose no danger sign. If one of them appears, go at once." },
} as const;

/** One question for each screen: what is wrong, the danger signs, the other signs, and then what to do. */
export default function SymptomChecker() {
  const [params, setParams] = useSearchParams(), country = useCountry();
  const symptom = SYMPTOMS.find((s) => s.id === params.get("for")) ?? null;
  const [step, setStep] = useState(0), [picked, setPicked] = useState<Set<string>>(new Set());
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { setPicked(new Set()); setStep(0); }, [symptom]);
  const go = (n: number) => { setStep(n); window.scrollTo({ top: 0 }); top.current?.focus({ preventScroll: true }); };
  const answers = useNews(600, QUESTIONS_CATEGORY);
  const near = useMemo(() => (symptom ? (answers ?? []).filter((n) => { const t = `${n.title} ${n.info.about}`.toLowerCase(); return t.includes(symptom.look) || t.includes(symptom.name[0].toLowerCase()); }).slice(0, 4) : []), [answers, symptom]);
  const toggle = (k: string) => setPicked((p) => { const n = new Set(p); if (!n.delete(k)) n.add(k); return n; });

  if (!symptom) return (
    <HealthShell path="/symptom-checker" about="a symptom" title="What is bothering you?" lead="Choose one. Your answers never leave this page.">
      <Part className="sm:py-20"><ul className="grid gap-x-16 sm:grid-cols-2 lg:grid-cols-3">{SYMPTOMS.map((s) => <li key={s.id} className="border-b hx-line"><button type="button" onClick={() => setParams({ for: s.id })} className="hx group flex w-full items-center justify-between gap-4 py-7 text-left text-[1.6rem] leading-tight hover:text-primary">{s.name[0]}<ArrowRight className="h-6 w-6 shrink-0 text-primary opacity-40 transition group-hover:translate-x-1.5 group-hover:opacity-100" aria-hidden /></button></li>)}</ul></Part>
    </HealthShell>
  );

  if (step < 2) {
    const danger = step === 0, list = danger ? symptom.now : symptom.today, kind = danger ? "now" : "today", any = [...picked].some((k) => k.startsWith(kind));
    return (
      <div className="site-health">
        <div ref={top} tabIndex={-1} className={cn(wrap, "max-w-4xl pb-24 pt-10 outline-none sm:pt-16")}>
          <div role="progressbar" aria-label="Steps" aria-valuemin={0} aria-valuemax={3} aria-valuenow={step + 1} className="flex gap-2">{[0, 1, 2].map((i) => <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-foreground/10")} />)}</div>
          <button type="button" onClick={() => (step ? go(0) : setParams({}))} className="mt-9 inline-flex items-center gap-2 text-lg font-bold text-primary"><ArrowRight className="h-5 w-5 rotate-180" aria-hidden />{step ? "Back" : symptom.name[0]}</button>
          <h1 className="hx mt-6 text-[2.4rem] leading-[1.08] sm:text-[4rem]">{danger ? "Is any of these true right now?" : "And any of these?"}</h1>
          <ul className="mt-10 space-y-3">{list.map((x, i) => { const k = `${kind}${i}`, on = picked.has(k); return <li key={k}><button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(k)} className={cn("flex w-full items-center gap-5 rounded-3xl px-6 py-6 text-left text-xl leading-snug transition-colors sm:px-8", on ? "bg-primary font-semibold text-primary-foreground" : "bg-foreground/[0.05] hover:bg-foreground/[0.09]")}><span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2", on ? "border-white bg-white text-primary" : "border-foreground/30")}>{on && <Check className="h-5 w-5" strokeWidth={3} aria-hidden />}</span>{x[0]}</button></li>; })}</ul>
          <div className="sticky bottom-0 -mx-6 mt-8 bg-gradient-to-t from-background via-background to-transparent px-6 pb-6 pt-8"><button type="button" onClick={() => go(danger && any ? 2 : step + 1)} className={cn(solid, "h-16 w-full text-xl sm:w-auto sm:px-12")}>{any ? (danger ? "Show what to do" : "Continue") : "None of these"}</button></div>
        </div>
      </div>
    );
  }

  const level = urgency(symptom, picked) as keyof typeof VERDICT, v = VERDICT[level], listener = listenerOf(country);
  return (
    <div className="site-health">
      <header ref={top} tabIndex={-1} className={cn("text-white outline-none", v.tone)}><div className={cn(wrap, "py-16 sm:py-28")}><p className="text-xl font-semibold text-white/80">{symptom.name[0]}</p><h1 className="hx mt-4 max-w-4xl text-[2.9rem] leading-[1.03] sm:text-[5.25rem]">{v.title}</h1><p className="mt-6 max-w-2xl text-xl leading-relaxed text-white/90 sm:text-2xl">{v.text}</p>
        <div className="mt-10 flex flex-wrap gap-3">{level === "now" && <a href={`tel:${country.ambulance}`} className={cn(button, "h-16 bg-white px-10 text-2xl text-[#a32620]")}>Call {country.ambulance}</a>}<Link to="/get-help" className={cn(button, "h-16 bg-white/15 hover:bg-white/25")}>Find care near you</Link></div>
        {symptom.id === "low-mood" && <p className="mt-8 max-w-2xl text-xl leading-relaxed">You do not have to face this alone. {listener ? <a href={`tel:${listener[1]}`} className="font-bold underline underline-offset-4">{listener[0]}: {listener[2]}</a> : <a href={FIND_LISTENER} target="_blank" rel="noopener noreferrer" className="font-bold underline underline-offset-4">Find a free line in your country</a>}</p>}
      </div></header>
      <Part><div className="grid gap-16 lg:grid-cols-2 lg:gap-24">
        <div><h2 className="hx text-[2.1rem] leading-tight sm:text-[2.75rem]">What helps now</h2><ul className="mt-8 space-y-6">{symptom.home.map((c) => <li key={c[0]} className="flex gap-5 text-xl leading-relaxed"><Check className="mt-1.5 h-6 w-6 shrink-0 text-primary" strokeWidth={2.5} aria-hidden />{c[0]}</li>)}</ul>{level === "home" && symptom.days > 0 && <p className="mt-8 text-xl font-bold">Not better in {symptom.days} {symptom.days === 1 ? "day" : "days"}? See a health worker.</p>}</div>
        <div><h2 className="hx text-[2.1rem] leading-tight sm:text-[2.75rem]">What often causes it</h2><ul className="mt-8 space-y-6 text-xl leading-relaxed text-foreground/80">{symptom.causes.map((c) => <li key={c[0]}>{c[0]}</li>)}</ul><p className="mt-8 text-lg text-foreground/60">Only an examination and tests can tell which one it is.</p></div>
      </div>
      <div className="mt-14 flex flex-wrap gap-3"><button type="button" onClick={() => { setPicked(new Set()); setStep(0); setParams({}); }} className={quiet}>Start again</button><a href={whatsapp(summaryOf(symptom, picked, "en", { age: "", since: "" }))} target="_blank" rel="noopener noreferrer" className={quiet}>Send to our student consultant</a></div></Part>
      {level !== "now" && <section className="pb-16 sm:pb-28"><div className={wrap}><EmergencyBar /></div></section>}
      {near.length > 0 && <Part soft title="Read more"><ul>{near.map((n) => <li key={n.id} className="border-t hx-line last:border-b"><Link to={newsPath(n)} className="hx group flex items-center justify-between gap-6 py-7 text-[1.5rem] leading-tight hover:text-primary">{n.title}<ArrowRight className="h-6 w-6 shrink-0 text-primary" aria-hidden /></Link></li>)}</ul></Part>}
    </div>
  );
}
