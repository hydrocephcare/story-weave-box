import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, ChevronRight, Phone } from "lucide-react";
import HealthShell, { H2 } from "@/components/health/HealthShell";
import { SYMPTOMS, summaryOf, urgency } from "@/health/triage.js";
import { whatsapp } from "@/health/contact.js";
import { useLang, useSay } from "@/health/lang";
import { QUESTIONS_CATEGORY, newsPath, useNews } from "@/lib/news";
import { cn } from "@/lib/utils";

const VERDICT = {
  now: { tone: "bg-[#8f1d1d] text-white", title: ["Go to hospital now", "Nenda hospitali sasa"], text: ["You ticked a danger sign. Go to the nearest hospital or call for an ambulance. Do not drive yourself.", "Umechagua dalili ya hatari. Nenda hospitali iliyo karibu au ita ambulensi. Usiendeshe gari mwenyewe."] },
  today: { tone: "bg-[#8a5a00] text-white", title: ["See a health worker today", "Muone mhudumu wa afya leo"], text: ["This needs to be checked today at a clinic or health centre.", "Hii inahitaji kuangaliwa leo kliniki au kituo cha afya."] },
  home: { tone: "bg-[#14532d] text-white", title: ["You can start with care at home", "Unaweza kuanza kujitunza nyumbani"], text: ["No danger sign was ticked. Watch for the signs above and go at once if one appears.", "Hakuna dalili ya hatari iliyochaguliwa. Angalia dalili zilizo hapo juu na uende mara moja ikiwa mojawapo itatokea."] },
} as const;

function Ticks({ list, kind, picked, toggle }: { list: string[][]; kind: string; picked: Set<string>; toggle: (k: string) => void }) {
  const say = useSay();
  return <ul className="mt-3 divide-y divide-border border-y border-border">{list.map((x, i) => { const k = `${kind}${i}`, on = picked.has(k); return <li key={k}><button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(k)} className="flex w-full items-center gap-4 py-3.5 text-left text-[1.0625rem] leading-snug hover:text-primary"><span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2", on ? "border-primary bg-primary text-primary-foreground" : "border-foreground/30")}>{on && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}</span><span className={on ? "font-bold" : ""}>{say(x)}</span></button></li>; })}</ul>;
}

export default function SymptomChecker() {
  const say = useSay(), lang = useLang();
  const [params, setParams] = useSearchParams();
  const symptom = SYMPTOMS.find((s) => s.id === params.get("for")) ?? null;
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [age, setAge] = useState(""), [since, setSince] = useState(""), [done, setDone] = useState(false);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => { setPicked(new Set()); setDone(false); }, [symptom]);
  useEffect(() => { if (done) result.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [done]);
  const answers = useNews(600, QUESTIONS_CATEGORY);
  const near = useMemo(() => (symptom ? (answers ?? []).filter((n) => { const t = `${n.title} ${n.info.about}`.toLowerCase(); return t.includes(symptom.look) || t.includes(symptom.name[0].toLowerCase()); }).slice(0, 5) : []), [answers, symptom]);
  const toggle = (k: string) => { setDone(false); setPicked((p) => { const n = new Set(p); if (!n.delete(k)) n.add(k); return n; }); };
  const level = symptom ? urgency(symptom, picked) as keyof typeof VERDICT : "home", v = VERDICT[level];
  const field = "mt-1.5 h-12 w-full rounded-xl border border-border bg-card px-4 text-base font-normal outline-none focus:border-primary";

  return (
    <HealthShell path="/symptom-checker" about={symptom?.name[0].toLowerCase()} title={["Symptom checker", "Angalia dalili zako"]} lead={["Choose what is bothering you, tick what fits, and see how soon you need care. Your answers never leave this page.", "Chagua kinachokusumbua, weka alama panapofaa, na uone unahitaji huduma kwa haraka gani. Majibu yako hayatoki kwenye ukurasa huu."]}>
      <h2 className="font-serif text-2xl font-bold">{say(["1. What is the main problem?", "1. Tatizo kuu ni nini?"])}</h2>
      <div className="mt-4 flex flex-wrap gap-2.5">{SYMPTOMS.map((s) => <button key={s.id} type="button" aria-pressed={symptom?.id === s.id} onClick={() => setParams({ for: s.id }, { replace: true, preventScrollReset: true })} className={cn("min-h-11 rounded-full px-5 py-2 text-base font-bold", symptom?.id === s.id ? "bg-[hsl(var(--ink))] text-white dark:bg-primary dark:text-primary-foreground" : "bg-muted hover:bg-muted/70")}>{say(s.name)}</button>)}</div>
      {symptom && (
        <>
          <H2>{say(["2. Danger signs: tick any that is true", "2. Dalili za hatari: weka alama ikiwa ni kweli"])}</H2>
          <Ticks list={symptom.now} kind="now" picked={picked} toggle={toggle} />
          <H2>{say(["3. Is any of these true?", "3. Je, kuna moja ya hizi?"])}</H2>
          <Ticks list={symptom.today} kind="today" picked={picked} toggle={toggle} />
          <div className="mt-7 grid gap-4 sm:max-w-2xl sm:grid-cols-2">
            <label className="text-base font-bold">{say(["Age", "Umri"])}<input value={age} onChange={(e) => setAge(e.target.value.slice(0, 20))} className={field} /></label>
            <label className="text-base font-bold">{say(["When did it start?", "Ilianza lini?"])}<input value={since} onChange={(e) => setSince(e.target.value.slice(0, 60))} className={field} /></label>
          </div>
          <button type="button" onClick={() => setDone(true)} className="mt-7 h-14 w-full rounded-full bg-primary px-8 text-lg font-bold text-primary-foreground sm:w-auto">{say(["Show what to do", "Onyesha la kufanya"])}</button>
        </>
      )}
      {symptom && done && (
        <div ref={result} className="scroll-mt-24" aria-live="polite">
          <section className={cn("mt-10 rounded-2xl px-5 py-6 sm:px-8 sm:py-8", v.tone)}>
            <h2 className="font-serif text-[1.8rem] font-bold leading-tight sm:text-[2.3rem]">{say(v.title)}</h2>
            <p className="mt-2 max-w-2xl text-lg leading-relaxed text-white/90">{say(v.text)}</p>
            {level === "now" && <div className="mt-5 flex flex-wrap gap-2.5">{[["999", "999"], ["112", "112"], ["1199", say(["1199 Red Cross", "1199 Msalaba Mwekundu"])]].map(([n, l]) => <a key={n} href={`tel:${n}`} className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-base font-bold text-[#8f1d1d]"><Phone className="h-[18px] w-[18px]" aria-hidden />{l}</a>)}</div>}
            {level === "now" && symptom.id === "low-mood" && <p className="mt-4 text-lg">{say(["You do not have to face this alone. Befrienders Kenya: 0722 178 177. Stay with someone you trust.", "Huhitaji kukabili hili peke yako. Befrienders Kenya: 0722 178 177. Kaa na mtu unayemwamini."])}</p>}
          </section>
          <div className="mt-2 grid gap-x-12 md:grid-cols-2">
            <div><H2 className="mt-8">{say(["What often causes it", "Mara nyingi husababishwa na"])}</H2><ul className="mt-3 list-disc space-y-2 pl-5 text-[1.0625rem] leading-relaxed marker:text-primary">{symptom.causes.map((c) => <li key={c[0]}>{say(c)}</li>)}</ul><p className="mt-3 text-base text-muted-foreground">{say(["Only an examination and tests can tell which one it is.", "Ni uchunguzi na vipimo tu vinavyoweza kujua ni kipi."])}</p></div>
            <div><H2 className="mt-8">{say(["What helps now", "Kinachosaidia sasa"])}</H2><ul className="mt-3 list-disc space-y-2 pl-5 text-[1.0625rem] leading-relaxed marker:text-primary">{symptom.home.map((c) => <li key={c[0]}>{say(c)}</li>)}</ul>{level === "home" && symptom.days > 0 && <p className="mt-3 text-[1.0625rem] font-bold">{say([`See a health worker if it is not better in ${symptom.days} ${symptom.days === 1 ? "day" : "days"}.`, `Muone mhudumu wa afya ikiwa hujapata nafuu ndani ya siku ${symptom.days}.`])}</p>}</div>
          </div>
          <div className="mt-7 flex flex-wrap gap-2.5">
            <Link to="/get-help" className="inline-flex h-12 items-center rounded-full bg-primary px-6 text-base font-bold text-primary-foreground">{say(["Find a hospital near you", "Pata hospitali karibu nawe"])}</Link>
            <a href={whatsapp(summaryOf(symptom, picked, lang, { age, since }))} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center rounded-full border border-border px-6 text-base font-bold hover:border-primary/60">{say(["Send this to the student consultant", "Tuma kwa mshauri mwanafunzi"])}</a>
          </div>
          {near.length > 0 && <><H2>{say(["Read more", "Soma zaidi"])}</H2><ul className="mt-2 divide-y divide-border border-y border-border">{near.map((n) => <li key={n.id}><Link to={newsPath(n)} className="flex items-center justify-between gap-3 py-3.5 text-lg font-bold hover:text-primary">{n.title}<ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden /></Link></li>)}</ul></>}
        </div>
      )}
    </HealthShell>
  );
}
