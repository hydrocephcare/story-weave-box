import { useState } from "react";
import { MessageCircle, Printer } from "lucide-react";
import HealthShell, { H2 } from "@/components/health/HealthShell";
import { BRING, REASONS } from "@/health/visit.js";
import { useSay } from "@/health/lang";
import { cn } from "@/lib/utils";

/** A list to take to the clinic: what to bring, what to ask, and room for the reader's own words. */
export default function VisitPlan() {
  const say = useSay();
  const [id, setId] = useState("new"), [off, setOff] = useState<string[]>([]), [own, setOwn] = useState("");
  const reason = REASONS.find((r) => r.id === id)!, chosen = reason.ask.filter((q) => !off.includes(q[0]));
  const text = [say(["My questions for the clinic", "Maswali yangu kwa kliniki"]), "", ...chosen.map((q) => `- ${say(q)}`), ...own.split("\n").filter((l) => l.trim()).map((l) => `- ${l.trim()}`)].join("\n");
  return (
    <HealthShell path="/visit-plan" about="a clinic visit" title={["Get ready for your clinic visit", "Jiandae kwa ziara ya kliniki"]} lead={["Visits are short. Choose the reason, keep the questions that matter to you, and take the list with you.", "Muda na daktari ni mfupi. Chagua sababu, baki na maswali muhimu kwako, na uende na orodha."]}>
      <div role="group" aria-label={say(["Reason", "Sababu"])} className="flex flex-wrap gap-2.5 print:hidden">{REASONS.map((r) => <button key={r.id} type="button" aria-pressed={id === r.id} onClick={() => { setId(r.id); setOff([]); }} className={cn("min-h-11 rounded-full px-5 py-2 text-base font-bold", id === r.id ? "bg-[hsl(var(--ink))] text-white dark:bg-primary dark:text-primary-foreground" : "bg-muted hover:text-primary")}>{say(r.name)}</button>)}</div>
      <H2 className="mt-8">{say(["Ask", "Uliza"])}</H2>
      <ul className="mt-3 divide-y divide-border border-y border-border">{reason.ask.map((q) => <li key={q[0]}><label className={cn("flex cursor-pointer items-start gap-4 py-4 text-xl font-semibold leading-snug", off.includes(q[0]) && "text-muted-foreground line-through print:hidden")}><input type="checkbox" checked={!off.includes(q[0])} onChange={() => setOff((o) => (o.includes(q[0]) ? o.filter((x) => x !== q[0]) : [...o, q[0]]))} className="mt-1 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />{say(q)}</label></li>)}</ul>
      <label className="mt-5 block text-base font-bold">{say(["Your own questions", "Maswali yako mwenyewe"])}<textarea rows={3} maxLength={800} value={own} onChange={(e) => setOwn(e.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-card px-4 py-3 text-lg font-normal outline-none focus:border-primary" /></label>
      <div className="mt-5 flex flex-wrap gap-2.5 print:hidden"><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-base font-bold text-primary-foreground"><MessageCircle className="h-5 w-5" aria-hidden />{say(["Send the list to myself", "Jitumie orodha"])}</a><button type="button" onClick={() => window.print()} className="inline-flex h-12 items-center gap-2 rounded-full border border-border px-6 text-base font-bold"><Printer className="h-5 w-5" aria-hidden />{say(["Print", "Chapisha"])}</button></div>
      <H2>{say(["Take with you", "Beba"])}</H2>
      <ul className="mt-3 space-y-3">{BRING.map((b) => <li key={b[0]} className="flex gap-3 text-[1.125rem] leading-relaxed"><span className="mt-[0.7rem] h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />{say(b)}</li>)}</ul>
      <p className="mt-6 max-w-3xl text-[1.125rem] leading-relaxed">{say(["Before you leave, say back in your own words what you will do next. If something is not clear, ask again.", "Kabla ya kuondoka, rudia kwa maneno yako utakachofanya. Kama kitu hakiko wazi, uliza tena."])}</p>
    </HealthShell>
  );
}
