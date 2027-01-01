import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, ClipboardCopy, Moon, Sun, Sunrise, Sunset } from "lucide-react";
import { quiet } from "@/components/health/HealthShell";
import { inWords } from "@/health/noteRead.js";
import { addressOf } from "@/lib/hosts.js";
import { cn } from "@/lib/utils";

export type NoteLine = { written: string; name: string; plain: string; sure: boolean };
export type NoteMedicine = { name: string; brand: string; written: string; form: string; sure: boolean; check: string[]; strength: string; amount: string; route: string; times: string; slots: boolean[] | null; days: string; use: string; ours: boolean; to: string; slug: string };
export type Note = { kind: string; label: string; twice: boolean; summary: string; medicines: NoteMedicine[]; clashes: { a: string; b: string; why: string }[]; conditions: NoteLine[]; findings: NoteLine[]; plan: NoteLine[]; lines: string[]; shorthand: { code: string; full: string; plain: string }[]; unclear: number };

const DAY = [[Sunrise, "Morning"], [Sun, "Midday"], [Sunset, "Evening"], [Moon, "Night"]] as const;
const Go = ({ to, className, children }: { to: string; className?: string; children: ReactNode }) => { const a = addressOf(to); return a.includes("health.") ? <Link to={to} className={className}>{children}</Link> : <a href={a} className={className}>{children}</a>; };
const Unsure = () => <span className="inline-flex items-center gap-1.5 rounded-md bg-[#8a5a00] px-2 py-0.5 text-[0.8125rem] font-bold text-white"><AlertTriangle className="h-3.5 w-3.5" aria-hidden />Check this</span>;

function Medicine({ m }: { m: NoteMedicine }) {
  const how = [m.amount, m.route].filter(Boolean).join(", ");
  return (
    <li className="py-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><h3 className="hx text-[1.35rem] leading-tight">{m.to ? <Go to={m.to} className="text-primary hover:underline">{m.name}</Go> : m.name}{m.strength && <span className="text-foreground"> {m.strength}</span>}</h3>{!m.sure && <Unsure />}</div>
      {m.use && <p className="mt-1 text-[1.0625rem]">For {m.use.charAt(0).toLowerCase()}{m.use.slice(1)}{m.brand && <span className="text-foreground/65"> ({m.brand})</span>}</p>}
      <div className="mt-4 grid items-center gap-x-8 gap-y-4 sm:grid-cols-[auto_1fr]">
        {m.slots && <ul className="grid w-full max-w-[20rem] grid-cols-4 gap-1.5 sm:w-[20rem]" aria-hidden>{DAY.map(([Icon, n], i) => <li key={n} className={cn("rounded-lg py-2 text-center text-[0.8125rem] font-semibold", m.slots![i] ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06] text-foreground/45")}><Icon className="mx-auto mb-1 h-5 w-5" />{n}</li>)}</ul>}
        <div><p className="text-[1.0625rem] font-bold">{m.times || "Ask how often to take it"}{m.days && `. ${m.days}`}</p>{how && <p className="text-base text-foreground/75">{how}</p>}</div>
      </div>
      {m.check.length > 0 && <ul className="mt-4 space-y-1 border-l-[3px] border-[#c98a12] pl-4 text-base">{m.check.map((c) => <li key={c}>{c}</li>)}</ul>}
      {m.written && <p className="mt-3 text-[0.9375rem] text-foreground/65">On the paper: {m.written}</p>}
    </li>
  );
}
function Lines({ title, list }: { title: string; list: NoteLine[] }) {
  if (!list.length) return null;
  return (
    <section className="mt-10"><h2 className="hx text-[1.4rem]">{title}</h2>
      <dl className="mt-3 divide-y divide-foreground/10 border-y hx-line">{list.map((x) => <div key={x.written} className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[13rem_1fr]"><dt className="font-bold">{x.name || x.written}{x.name && x.name.toLowerCase() !== x.written.toLowerCase() && <span className="block text-[0.9375rem] font-normal text-foreground/65">{x.written}</span>}{!x.sure && <span className="mt-1.5 block"><Unsure /></span>}</dt><dd className="text-[1.0625rem] leading-relaxed">{x.plain || "Ask what this means."}</dd></div>)}</dl>
    </section>
  );
}

/** What the paper says, in the order a patient needs it: the short version, what to check, the medicines, the illness, the rest. */
export default function NoteResult({ note }: { note: Note }) {
  const [copied, setCopied] = useState(false), words = inWords(note);
  return (
    <div>
      <p className="text-base font-bold text-primary">{note.label}</p>
      <h2 className="hx mt-1 text-[1.75rem] leading-tight">What this paper says</h2>
      {note.summary && <p className="mt-3 text-[1.125rem] leading-relaxed">{note.summary}</p>}
      {note.unclear > 0 && <p className="mt-5 rounded-xl bg-[#8a5a00] px-5 py-4 text-[1.0625rem] font-semibold text-white">{note.unclear === 1 ? "One part is" : `${note.unclear} parts are`} hard to read. Take the paper to the pharmacist or the clinic before you use {note.medicines.some((m) => !m.sure) ? "those medicines" : "it"}.</p>}
      {note.clashes.map((c) => <p key={c.a + c.b} className="mt-4 rounded-xl bg-[#b3261e] px-5 py-4 text-[1.0625rem] text-white"><strong>{c.a} with {c.b}:</strong> {c.why} Ask the doctor or the pharmacist before you take both.</p>)}
      {note.medicines.length > 0 && <section className="mt-9"><h2 className="hx text-[1.4rem]">{note.medicines.length === 1 ? "The medicine" : `The ${note.medicines.length} medicines`}</h2><ul className="mt-2 divide-y divide-foreground/10 border-y hx-line">{note.medicines.map((m, i) => <Medicine key={m.name + i} m={m} />)}</ul></section>}
      <Lines title="The illness" list={note.conditions} />
      <Lines title={note.kind === "lab" ? "The results" : "What was found"} list={note.findings} />
      <Lines title="What happens next" list={note.plan} />
      {note.shorthand.length > 0 && <details className="mt-10"><summary className="cursor-pointer text-[1.0625rem] font-bold text-primary">The shorthand on this paper</summary><dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">{note.shorthand.map((s) => <div key={s.code + s.full}><dt className="font-bold">{s.code}: {s.full}</dt><dd className="text-base text-foreground/75">{s.plain}</dd></div>)}</dl></details>}
      {note.lines.length > 0 && <details className="mt-5"><summary className="cursor-pointer text-[1.0625rem] font-bold text-primary">The paper, word for word</summary><p className="mt-3 whitespace-pre-line text-base leading-relaxed">{note.lines.join("\n")}</p></details>}
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" className={quiet} onClick={() => { void navigator.clipboard?.writeText(words).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }).catch(() => undefined); }}>{copied ? <Check className="h-4 w-4" aria-hidden /> : <ClipboardCopy className="h-4 w-4" aria-hidden />}{copied ? "Copied" : "Copy it"}</button>
        <a className={quiet} href={`https://wa.me/?text=${encodeURIComponent(words.slice(0, 1800))}`} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
        <button type="button" className={quiet} onClick={() => window.print()}>Print</button>
      </div>
      <p className="mt-6 text-[0.9375rem] leading-relaxed text-foreground/70">A computer read this photo{note.twice ? " two times and compared the answers" : ""}. It can still be wrong. The pharmacist who gives you the medicine has the last word.</p>
    </div>
  );
}
