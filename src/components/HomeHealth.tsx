import { Link } from "react-router-dom";
import { ChevronRight, Phone } from "lucide-react";
import { LangSwitch } from "@/components/health/HealthShell";
import { HEALTH_PAGES } from "@/health/pages.js";
import { SYMPTOMS } from "@/health/triage.js";
import { useSay } from "@/health/lang";

/** Health help on the home page: one tap on what is wrong, the tools beside it. */
export default function HomeHealth() {
  const say = useSay();
  const tools = HEALTH_PAGES.filter((p) => ["/first-aid", "/outbreaks", "/medicines", "/lab-results", "/health-calculators", "/vaccines", "/wellbeing", "/get-help"].includes(p.to));
  return (
    <section className="mx-auto max-w-6xl px-5 pt-10 sm:pt-14" aria-labelledby="home-health">
      <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-foreground pt-3"><h2 id="home-health" className="font-serif text-2xl font-bold sm:text-[2rem]"><Link to="/health" className="hover:text-primary">{say(["Health for everyone", "Afya kwa wote"])}</Link></h2><LangSwitch /></div>
      <div className="mt-5 grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:gap-10">
        <div className="flex flex-col justify-between rounded-2xl bg-[hsl(var(--ink))] px-5 py-6 text-white sm:px-8 sm:py-8">
          <div><h3 className="font-serif text-2xl font-bold">{say(["What is bothering you?", "Nini kinakusumbua?"])}</h3><div className="mt-4 flex flex-wrap gap-2.5">{SYMPTOMS.slice(0, 9).map((s) => <Link key={s.id} to={`/symptom-checker?for=${s.id}`} className="inline-flex min-h-11 items-center rounded-full bg-white/10 px-5 py-2 text-base font-bold hover:bg-white hover:text-[hsl(var(--ink))]">{say(s.name)}</Link>)}<Link to="/symptom-checker" className="inline-flex min-h-11 items-center px-3 text-base font-bold underline underline-offset-4">{say(["All symptoms", "Dalili zote"])}</Link></div></div>
          <a href="tel:999" className="mt-7 inline-flex items-center gap-2 text-base font-bold text-white/85 hover:text-white"><Phone className="h-4 w-4" aria-hidden />{say(["Emergency in Kenya: 999 or 112", "Dharura nchini Kenya: 999 au 112"])}</a>
        </div>
        <ul className="divide-y divide-border">{tools.map((p) => <li key={p.to}><Link to={p.to} className="group flex items-center justify-between gap-4 py-3.5"><span><span className="block text-lg font-bold leading-snug group-hover:text-primary">{say(p.name)}</span><span className="block text-base text-muted-foreground">{say(p.short)}</span></span><ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden /></Link></li>)}</ul>
      </div>
    </section>
  );
}
