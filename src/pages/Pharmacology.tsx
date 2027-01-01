import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import PageBand from "@/components/PageBand";
import { ALL_PDRUGS, pdrugById } from "@/pharm";
import { drugQuestions } from "@/clinical/grading";
import type { DrillKind } from "@/pharm/drills";
import { DRILLS } from "@/pharm/drills";
import { BrowseView, CancerView, CheatView, ConditionsView, DrugCard, PracticeView } from "@/components/pharm/PharmViews";
import McqSeries, { ResultCard, type SeriesResult } from "@/components/clinical/McqSeries";
import { saveDrill } from "@/components/clinical/labs/shared";
import { updateMetaTags } from "@/lib/seo";
import { plainOf } from "@/health/drugLink.js";
import { addressOf } from "@/lib/hosts.js";
import { PHARM_BASICS } from "@/pharm/basics";
import { YEAR4_PHARM_UNITS } from "@/pharm/year4";

const TABS = [
  { id: "start", label: "Start here" },
  { id: "browse", label: "Drug library" },
  { id: "cancer", label: "Cancer drugs" },
  { id: "conditions", label: "By condition" },
  { id: "cheat", label: "Cheat sheets" },
  { id: "practice", label: "Practice" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function DrugDrill() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const d = id ? pdrugById(id) : undefined;
  const [res, setRes] = useState<SeriesResult | null>(null);
  const [round, setRound] = useState(0);
  const qs = useMemo(() => (d ? drugQuestions(d) : []), [d, round]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (d) updateMetaTags({ title: `${d.name}: uses, side effects and cautions | Ompath Study`, description: d.why }); }, [d]);
  if (!d) return <Navigate to="/pharmacology" replace />;
  const first = d.name.split(" ")[0], card = sp.get("card") === "1";
  const main = "rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90", quiet = "rounded-xl border border-border px-5 py-2.5 font-semibold hover:border-primary hover:text-primary";
  return (
    <main>
      <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "Pharmacology", to: "/pharmacology" }, { label: "Drugs", to: "/pharmacology?tab=browse" }, { label: d.name }]} title={d.name} lead={card || res ? d.why : `${d.cls}. Answer from memory first; the drug card opens when you finish.`} />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8" key={`${d.id}-${round}`}>
        <div className="max-w-3xl space-y-5">
          {card || res ? (
            <>
              {res && <ResultCard title="Your score" pct={res.pct} />}
              <DrugCard d={d} defaultOpen lookupNotes />
              {plainOf(d.id) && <p className="rounded-xl bg-primary/[0.07] px-5 py-4 text-[15px]"><b>Explaining it to a patient?</b> Side effects in plain words, pregnancy, and which medicines clash: <a href={addressOf(`/medicines/${plainOf(d.id)!.slug}`)} className="font-bold text-primary hover:underline">{plainOf(d.id)!.name} in plain words</a></p>}
              <div className="flex flex-wrap gap-3">
                {card ? <Link to={`/pharmacology/drug/${d.id}`} className={main}>Test me on {first}</Link> : <button type="button" onClick={() => { setRes(null); setRound((r) => r + 1); }} className={main}>Try again</button>}
                <Link onClick={() => setRes(null)} to={`/pharmacology/drug/${ALL_PDRUGS[Math.floor(Math.random() * ALL_PDRUGS.length)].id}`} className={quiet}>Another drug</Link>
                <Link to="/pharmacology?tab=browse" className={quiet}>All drugs</Link>
              </div>
            </>
          ) : <McqSeries qs={qs} onFinish={(r) => { setRes(r); saveDrill(`drug-${d.id}`, "drug", "pharmacology", r); }} finishLabel="Show the drug card" />}
        </div>
      </div>
    </main>
  );
}

const H2 = "font-serif text-2xl font-bold";

function PharmStartView() {
  return (
    <div className="space-y-12">
      <section>
        <h2 className={H2}>20 questions to begin with</h2>
        <p className="mt-1 text-muted-foreground">Read each question, say the answer aloud, then open it.</p>
        <ol className="mt-2 grid items-start gap-x-10 md:grid-cols-2">
          {PHARM_BASICS.map((x, i) => (
            <li key={x.id}><details className="group border-b border-border"><summary className="flex cursor-pointer list-none items-start gap-3 py-3.5 [&::-webkit-details-marker]:hidden"><span className="w-6 shrink-0 font-semibold text-primary">{i + 1}</span><span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{x.q}</span><ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden /></summary>
              <div className="pb-4 pl-9 text-[15px] leading-relaxed"><p className="font-semibold text-primary">{x.a}</p><p className="mt-1 text-muted-foreground">{x.note}</p></div></details></li>
          ))}
        </ol>
      </section>
      <section>
        <h2 className={H2}>Then the drugs for each clinical rotation</h2>
        <div className="mt-2 grid items-start gap-x-10 md:grid-cols-2">
          {YEAR4_PHARM_UNITS.map((u) => (
            <details key={u.id} className="group border-b border-border"><summary className="flex cursor-pointer list-none items-center gap-3 py-3.5 [&::-webkit-details-marker]:hidden"><span className="flex-1 text-[15px] font-semibold">{u.name} <span className="font-normal text-muted-foreground">{u.topics.length} topics</span></span><ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden /></summary>
              <ol className="list-decimal space-y-1.5 pb-4 pl-5 text-[15px] leading-relaxed">{u.topics.map((t) => <li key={t}>{t}</li>)}</ol></details>
          ))}
        </div>
      </section>
      <p className="flex flex-wrap items-center gap-5"><Link to="/pharmacology?tab=browse" className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Next: the drug cards</Link><Link to="/pharmacology?tab=practice" className="font-semibold text-primary hover:underline">Practice questions</Link></p>
    </div>
  );
}

export default function Pharmacology() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const tab = (TABS.find((t) => t.id === sp.get("tab"))?.id ?? "start") as TabId;
  const drill = DRILLS.find((d) => d.id === sp.get("drill"))?.id as DrillKind | undefined;
  useEffect(() => { if (!id) updateMetaTags({ title: "Pharmacology: drug cards, conditions, cancer drugs and quizzes | Ompath Study", description: "A pharmacology library for every health course: cancer chemotherapy, first-line drugs for common conditions, interactions, name endings, pregnancy and kidney cautions, and practice questions." }); }, [id]);
  if (id) return <DrugDrill key={id} />;
  return (
    <main>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Pharmacology" }]} title="Pharmacology"
        lead={`What to give, how it works and what to watch for: ${ALL_PDRUGS.length} drug cards, common conditions, cancer drugs and questions.`}
        aside={<Link to="/pharmacology/quiz" className="rounded-full bg-[hsl(var(--highlight))] px-5 py-2.5 text-sm font-bold text-[hsl(var(--ink))] hover:opacity-90">Start a drug quiz</Link>}
        tabsLabel="Sections" tabs={TABS.map((t, i) => ({ value: i, label: t.label }))} tab={TABS.findIndex((t) => t.id === tab)} onTab={(i) => setSp(i ? { tab: TABS[i].id } : {})}
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8" key={tab}>
        {tab === "start" && <PharmStartView />}
        {tab === "browse" && <BrowseView />}
        {tab === "cancer" && <CancerView />}
        {tab === "conditions" && <ConditionsView />}
        {tab === "cheat" && <CheatView />}
        {tab === "practice" && <PracticeView initial={drill} />}
      </div>
    </main>
  );
}
