import { useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import AskBox from "@/components/health/AskBox";
import HealthArticle, { type Article } from "@/components/health/HealthArticle";
import HealthShell, { More, Part, wrap } from "@/components/health/HealthShell";
import SymptomResult, { known, type Asked } from "@/components/health/SymptomResult";
import { SIGN_GROUPS, TOGETHER_LIST, symptomPage } from "@/health/signPages.js";
import { readSigns, signOf } from "@/health/signs.js";
import { understand } from "@/lib/healthAsk";
import { cn } from "@/lib/utils";

const TRY = ["Fever, headache and body aches", "Burning when I pee", "Rash on both cheeks and joint pain", "Chest pain when I climb stairs", "Always tired and dizzy"];
/** Links of the old checker: ?for=fever */
const OLD: Record<string, string> = { stomach: "belly", chest: "chestpain", breathing: "breathless", back: "backpain", skin: "rash", "sore-throat": "throat", urine: "burnpee", diarrhea: "diarrhoea" };

/** Say what you feel, see what it could be. The reading and the reasoning happen on the reader's device. */
export default function Symptoms() {
  const state = useLocation().state as { q?: string; ids?: string[] } | null, [params] = useSearchParams(), old = params.get("for") ?? "";
  const [q, setQ] = useState(state?.q ?? ""), [asked, setAsked] = useState<Asked>(() => { const id = OLD[old] ?? old, from = state?.ids?.length ? known(state.ids) : signOf[id] ? [id] : null, r = from ? { yes: from, no: [] } : readSigns(state?.q ?? ""); return { yes: r.yes, no: r.no, skipped: [] }; });
  const [reading, setReading] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const ask = (text: string) => { const r = readSigns(text), down = () => requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    setQ(text); setAsked({ yes: r.yes, no: r.no, skipped: [] }); if (r.yes.length) return down();
    setReading(true); void understand(text).then((ids) => { setReading(false); if (ids.length) { setAsked({ yes: ids, no: [], skipped: [] }); down(); } });
  };
  const some = asked.yes.some((id) => !signOf[id].risk);
  return (
    <HealthShell path="/symptoms" about="my symptoms" title="What could it be?" lead={some ? undefined : "Write everything you feel, in your own words. You see which causes fit, how soon to get care, and what to ask your doctor."}
      hero={<><AskBox key={q} start={q} onAsk={ask} />{!some && <div className="mt-4 flex flex-wrap items-center gap-2 text-[0.9375rem]"><span className="text-foreground/60">Try</span>{TRY.map((t) => <button key={t} type="button" onClick={() => ask(t)} className="rounded-full bg-foreground/10 px-3.5 py-1.5 font-semibold text-foreground/90 hover:bg-foreground/20">{t}</button>)}</div>}{reading && <p role="status" className="mt-4 text-base text-foreground/70">Reading your words{"\u2026"}</p>}{q && !some && !reading && <p role="status" className="mt-4 max-w-2xl rounded-lg bg-background px-4 py-3 text-base">We did not recognise a symptom in that. Try short words, such as <strong>fever</strong> or <strong>stomach pain</strong>, or <Link to="/questions" state={{ q }} className="font-bold text-primary hover:underline">look in the questions</Link>.</p>}</>}>
      <div ref={top} className="scroll-mt-20" />
      {some && <div className={cn(wrap, "py-8")}><SymptomResult asked={asked} set={setAsked} /></div>}
      <Part title="Symptoms by part of the body" soft={some} side={<More to="/conditions">Conditions A to Z</More>}><div className="gap-x-10 sm:columns-2 lg:columns-3">{SIGN_GROUPS.map((g) => <section key={g.name} className="mb-8 break-inside-avoid"><h3 className="border-b-2 border-primary/70 pb-2 text-[1.0625rem] font-bold">{g.name}</h3><ul className="mt-2.5 gap-x-5 space-y-1.5 max-sm:columns-2">{g.list.map((s) => <li key={s.id}><Link to={s.to} className="text-base text-foreground/85 hover:text-primary hover:underline">{s.name}</Link></li>)}</ul></section>)}</div></Part>
      {!some && <Part title="Searched together" soft><ul className="gap-x-10 text-base sm:columns-2 lg:columns-3">{TOGETHER_LIST.map((t) => <li key={t.to} className="break-inside-avoid py-1"><Link to={t.to} className="text-foreground/85 hover:text-primary hover:underline">{t.name}</Link></li>)}</ul></Part>}
    </HealthShell>
  );
}

export function SymptomPage() {
  const { slug = "" } = useParams(), page = symptomPage(slug) as Article | null;
  if (!page) return <Missing to="/symptoms" label="All symptoms" />;
  return <HealthArticle key={page.path} page={page} />;
}
export const Missing = ({ to, label }: { to: string; label: string }) => <HealthShell path={to} title="This page does not exist" contact={false}><div className={cn(wrap, "py-10")}><More to={to}>{label}</More></div></HealthShell>;
