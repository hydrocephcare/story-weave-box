import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import HealthShell, { EmergencyBar, wrap } from "@/components/health/HealthShell";
import { FIRST_AID } from "@/health/firstAid.js";
import { cn } from "@/lib/utils";

/** Emergency steps: the emergencies on the left, the steps in large type on the right. Once opened it also works without internet. */
export default function FirstAid() {
  const { hash } = useLocation(), go = useNavigate();
  const [id, setId] = useState(() => (FIRST_AID.some((f) => f.id === hash.slice(1)) ? hash.slice(1) : "cpr"));
  useEffect(() => { const want = hash.slice(1); if (FIRST_AID.some((f) => f.id === want)) { setId(want); window.setTimeout(() => document.getElementById("steps")?.scrollIntoView({ block: "start" }), 60); } }, [hash]);
  const at = Math.max(0, FIRST_AID.findIndex((f) => f.id === id)), f = FIRST_AID[at], next = FIRST_AID[(at + 1) % FIRST_AID.length];
  return (
    <HealthShell path="/first-aid" title="First aid" lead="What to do in the first minutes. Call for help first." hero={<EmergencyBar />}>
      <div className={cn(wrap, "grid gap-x-10 py-8 sm:py-12 lg:grid-cols-[18rem_1fr]")}>
        <nav aria-label="Emergencies" className="lg:sticky lg:top-28 lg:self-start">
          <label className="block text-base font-bold lg:hidden">Emergency<select value={f.id} onChange={(e) => go(`#${e.target.value}`, { replace: true })} className="mt-2 h-12 w-full rounded-xl bg-foreground/[0.06] px-5 text-[1.0625rem] font-normal">{FIRST_AID.map((x) => <option key={x.id} value={x.id}>{x.name[0]}</option>)}</select></label>
          <ul className="hidden space-y-1 lg:block">{FIRST_AID.map((x) => <li key={x.id}><button type="button" aria-current={x.id === f.id ? "true" : undefined} onClick={() => go(`#${x.id}`, { replace: true })} className={cn("w-full rounded-xl px-5 py-3 text-left text-base font-semibold transition-colors", x.id === f.id ? "bg-primary text-primary-foreground" : "text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground")}>{x.name[0]}</button></li>)}</ul>
        </nav>
        <article id="steps" className="scroll-mt-24 pt-8 lg:pt-0">
          <h2 className="hx text-[1.6rem] leading-[1.06] sm:text-[1.75rem]">{f.name[0]}</h2>
          <ol className="mt-6 space-y-4">{f.steps.map((s, i) => <li key={s[0]} className="grid grid-cols-[2rem_1fr] items-baseline gap-x-3 sm:grid-cols-[2.75rem_1fr]"><span className="hx text-[1.6rem] leading-none text-primary sm:text-[1.75rem]" aria-hidden>{i + 1}</span><p className="text-[1.0625rem] leading-relaxed sm:text-lg sm:leading-[1.5]">{s[0]}</p></li>)}</ol>
          <section className="mt-9 rounded-xl bg-[#c0322b]/[0.08] px-5 py-6 dark:bg-[#c0322b]/20 sm:px-7 sm:py-7"><h3 className="hx text-xl text-[#a32620] dark:text-[#ff9d94]">Never</h3><ul className="mt-5 space-y-4 text-[1.0625rem] leading-relaxed">{f.stop.map((s) => <li key={s[0]}>{s[0]}</li>)}</ul></section>
          <button type="button" onClick={() => go(`#${next.id}`, { replace: true })} className="mt-8 inline-flex items-center gap-2.5 text-base font-bold text-primary">Next: {next.name[0]}<ArrowRight className="h-5 w-5" aria-hidden /></button>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-foreground/60">A practical first aid course is worth a day of your time. The Red Cross, Red Crescent and St John teach them in most countries.</p>
        </article>
      </div>
    </HealthShell>
  );
}
