import { Link } from "react-router-dom";
import { ChevronRight, Phone } from "lucide-react";
import HealthShell, { H2 } from "@/components/health/HealthShell";
import { NewsTile } from "@/components/news/NewsCard";
import { FIRST_AID } from "@/health/firstAid.js";
import { HEALTH_PAGES } from "@/health/pages.js";
import { SYMPTOMS } from "@/health/triage.js";
import { useSay } from "@/health/lang";
import { QUESTIONS_CATEGORY, useNews } from "@/lib/news";

/** The front page of health for people who do not study medicine: what is wrong, what to do, who to ask. */
export default function HealthHub() {
  const say = useSay(), answers = useNews(6, QUESTIONS_CATEGORY);
  const tools = HEALTH_PAGES.filter((p) => ["/medicines", "/health-calculators", "/lab-results", "/outbreaks", "/vaccines", "/visit-plan", "/wellbeing", "/questions"].includes(p.to));
  const pill = "inline-flex min-h-11 items-center rounded-full px-5 py-2 text-base font-bold";
  return (
    <HealthShell path="/health" about="my health" title={["What do you need help with?", "Unahitaji msaada gani?"]} lead={["Check a symptom, act in an emergency, understand a medicine or a test, and find someone to talk to. Free, in English and Kiswahili.", "Angalia dalili, chukua hatua wakati wa dharura, elewa dawa au kipimo, na upate mtu wa kuzungumza naye. Bure, kwa Kiingereza na Kiswahili."]}>
      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <section className="rounded-2xl bg-[hsl(var(--ink))] px-5 py-6 text-white sm:px-8 sm:py-8">
          <h2 className="font-serif text-2xl font-bold sm:text-[2rem]">{say(["What is bothering you?", "Nini kinakusumbua?"])}</h2>
          <div className="mt-4 flex flex-wrap gap-2.5">{SYMPTOMS.map((s) => <Link key={s.id} to={`/symptom-checker?for=${s.id}`} className={`${pill} bg-white/10 hover:bg-white hover:text-[hsl(var(--ink))]`}>{say(s.name)}</Link>)}</div>
        </section>
        <section className="rounded-2xl bg-[#8f1d1d] px-5 py-6 text-white sm:px-8 sm:py-8">
          <h2 className="font-serif text-2xl font-bold sm:text-[2rem]">{say(["Emergency", "Dharura"])}</h2>
          <div className="mt-4 flex flex-wrap gap-2.5">{["999", "112", "1199"].map((n) => <a key={n} href={`tel:${n}`} className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-5 text-lg font-bold text-[#8f1d1d]"><Phone className="h-4 w-4" aria-hidden />{n}</a>)}</div>
          <ul className="mt-4 divide-y divide-white/20">{FIRST_AID.slice(0, 5).map((f) => <li key={f.id}><Link to={`/first-aid#${f.id}`} className="flex items-center justify-between py-2.5 text-[1.0625rem] font-bold underline-offset-4 hover:underline">{say(f.name)}<ChevronRight className="h-4 w-4" aria-hidden /></Link></li>)}</ul>
          <Link to="/first-aid" className="mt-2 inline-block text-base font-bold underline underline-offset-4">{say(["All first aid", "Huduma zote za kwanza"])}</Link>
        </section>
      </div>
      <ul className="mt-10 gap-x-10 border-t-2 border-foreground sm:columns-2">{tools.map((p) => <li key={p.to} className="break-inside-avoid border-b border-border"><Link to={p.to} className="group block py-5"><span className="block font-serif text-2xl font-bold group-hover:text-primary">{say(p.name)}</span><span className="mt-1 block text-[1.0625rem] text-foreground/75">{say(p.short)}</span></Link></li>)}</ul>
      {(answers?.length ?? 0) >= 3 && <><div className="flex items-end justify-between gap-4"><H2>{say(["People ask", "Watu huuliza"])}</H2><Link to="/questions" className="text-base font-bold text-primary hover:underline">{say(["All questions", "Maswali yote"])}</Link></div><div className="mt-5 grid gap-x-7 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">{answers!.slice(0, answers!.length >= 6 ? 6 : 3).map((n) => <NewsTile key={n.id} item={n} />)}</div></>}
    </HealthShell>
  );
}
