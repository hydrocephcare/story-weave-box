import { useState } from "react";
import { MessageCircle, Printer } from "lucide-react";
import HealthShell, { Part, field, quiet, solid, wrap } from "@/components/health/HealthShell";
import { BRING, REASONS } from "@/health/visit.js";
import { cn } from "@/lib/utils";

/** A list to take to the clinic: choices on the left, the sheet that comes out of them on the right. */
export default function VisitPlan() {
  const [id, setId] = useState("new"), [off, setOff] = useState<string[]>([]), [own, setOwn] = useState("");
  const reason = REASONS.find((r) => r.id === id)!, mine = own.split("\n").map((l) => l.trim()).filter(Boolean);
  const sheet = [...reason.ask.map((q) => q[0]).filter((q) => !off.includes(q)), ...mine], text = ["My questions for the clinic", "", ...sheet.map((q) => `- ${q}`)].join("\n");
  return (
    <HealthShell path="/visit-plan" about="a clinic visit" title="Make the most of your appointment" lead="Visits are short. Take the right questions with you.">
      <div className={cn(wrap, "grid gap-9 py-9 sm:py-12 lg:grid-cols-[1fr_1fr] lg:gap-12")}>
        <div className="site-frame">
          <h2 className="hx text-[1.35rem]">What is the visit about?</h2>
          <div role="group" aria-label="Reason" className="mt-6 flex flex-wrap gap-2.5">{REASONS.map((r) => <button key={r.id} type="button" aria-pressed={id === r.id} onClick={() => { setId(r.id); setOff([]); }} className={cn("min-h-12 rounded-lg px-6 py-2.5 text-base font-bold", id === r.id ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] hover:bg-foreground/[0.1]")}>{r.name[0]}</button>)}</div>
          <h2 className="hx mt-9 text-[1.35rem]">Keep what matters to you</h2>
          <ul className="mt-5 space-y-5">{reason.ask.map((q) => <li key={q[0]}><label className={cn("flex cursor-pointer items-start gap-4 text-[1.0625rem] leading-snug", off.includes(q[0]) && "text-foreground/45")}><input type="checkbox" checked={!off.includes(q[0])} onChange={() => setOff((o) => (o.includes(q[0]) ? o.filter((x) => x !== q[0]) : [...o, q[0]]))} className="mt-0.5 h-6 w-6 shrink-0 accent-[hsl(var(--primary))]" />{q[0]}</label></li>)}</ul>
          <label className="mt-8 block"><span className="hx text-[1.35rem]">Add your own</span><textarea rows={3} maxLength={800} value={own} onChange={(e) => setOwn(e.target.value)} className={cn(field, "mt-5 h-auto py-4")} /></label>
        </div>
        <div className="lg:sticky lg:top-28 lg:self-start">
          <section aria-live="polite" className="rounded-xl bg-[#fffdf5] px-5 py-6 text-slate-900 shadow-[0_40px_90px_-40px_rgb(6_40_38/0.45)] ring-1 ring-black/5 sm:px-8 sm:py-9"><h2 className="hx text-[1.35rem] leading-tight">My questions</h2><ol className="mt-5 space-y-5">{sheet.map((q, i) => <li key={q + i} className="grid grid-cols-[2rem_1fr] text-[1.0625rem] leading-snug"><span className="font-bold text-[#0f766e]">{i + 1}</span>{q}</li>)}</ol>{!sheet.length && <p className="mt-6 text-[1.0625rem] text-slate-500">Keep a question or write your own.</p>}</section>
          <div className="mt-5 flex flex-wrap gap-3 print:hidden"><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={solid}><MessageCircle className="h-5 w-5" aria-hidden />Send to myself</a><button type="button" onClick={() => window.print()} className={quiet}><Printer className="h-5 w-5" aria-hidden />Print</button></div>
        </div>
      </div>
      <Part soft title="Take with you"><ul className="grid gap-x-8 gap-y-5 text-[1.0625rem] leading-relaxed md:grid-cols-2">{BRING.map((b) => <li key={b[0]}>{b[0]}</li>)}</ul><p className="hx mt-9 max-w-3xl text-[1.2rem] leading-snug">Before you leave, say back in your own words what you will do next. If something is not clear, ask again.</p></Part>
    </HealthShell>
  );
}
