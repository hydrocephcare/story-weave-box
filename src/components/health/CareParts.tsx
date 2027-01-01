import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, Lock, Users } from "lucide-react";
import { EmergencyBar, field, quiet, solid } from "@/components/health/HealthShell";
import { AGES, CADRES, PLACES, REGISTERS, SINCE } from "@/health/care.js";
import { COUNTRIES, useCountry } from "@/health/country";
import { SOON } from "@/health/think.js";
import { cn } from "@/lib/utils";

export type Ai = { short: string; causes: { name: string; why: string; check: string; to: string }[]; danger: string[]; now: string[]; ask: string[]; soon: number };
export type About = { who: string; age: string; sex: string; pregnant: boolean; place: string; since: string; medicines: string; illnesses: string };
export type Question = { id: string; title: string; body: string; about: About; country: string; level: number; ai: Ai | null; open_to_all: boolean; status: string; created_at: string; answers: number; mine?: boolean };
export type Reply = { id: string; likely: string; body: string; next_step: string; soon: number; helped: boolean | null; created_at: string; name: string; cadre: string; regulator: string; country: string; workplace: string };
export type Doctor = { name: string; cadre: string; regulator: string; reg_no: string; country: string; workplace: string; about: string; status: string };

const api = async (body?: unknown, query = "") => {
  const r = await fetch(`/api/care${query}`, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000) } : { signal: AbortSignal.timeout(20_000) });
  const a = await r.json().catch(() => null) ?? { error: "This page is resting. Please try again in a minute.", none: true }; if (!r.ok || a.none) throw Object.assign(new Error(a.error || "Please try again in a minute."), { status: r.status }); return a;
};
export const care = { get: (query = "") => api(undefined, query), send: (body: unknown) => api(body) };
export const ago = (at: string) => { const m = Math.max(0, (Date.now() - new Date(at).getTime()) / 60000); return m < 60 ? "just now" : m < 1440 ? `${Math.floor(m / 60)} h ago` : m < 43200 ? `${Math.floor(m / 1440)} day${m < 2880 ? "" : "s"} ago` : new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); };
const words = "mt-1.5 w-full rounded-lg border hx-line bg-background px-4 py-3 text-[1.0625rem] font-normal leading-relaxed outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";
const Say = ({ children }: { children: ReactNode }) => <p role="alert" className="rounded-lg bg-[#b3261e] px-4 py-3 text-base font-semibold text-white">{children}</p>;
const Pick = ({ name, list, value, set, need }: { name: string; list: readonly string[]; value: string; set: (v: string) => void; need?: boolean }) => <label className="block text-base font-bold">{name}<select required={need} value={value} onChange={(e) => set(e.target.value)} className={field}><option value="">{need ? "Choose" : "Not sure"}</option>{list.map((x) => <option key={x}>{x}</option>)}</select></label>;

export type Draft = { text: string; who: string; age: string; sex: string; pregnant: boolean; place: string; since: string; medicines: string; illnesses: string; all: boolean };
export const EMPTY: Draft = { text: "", who: "me", age: "", sex: "", pregnant: false, place: "", since: "", medicines: "", illnesses: "", all: false };
/** The words first; the rest of what a doctor needs to know opens once there is something to answer. */
export function AskForm({ start, signedIn, onAsk }: { start: Draft; signedIn: boolean; onAsk: (d: Draft & { country: string }) => Promise<void> }) {
  const [d, setD] = useState(start), [busy, setBusy] = useState(false), [error, setError] = useState(""), c = useCountry(), on = <K extends keyof Draft>(k: K) => (v: Draft[K]) => setD((x) => ({ ...x, [k]: v })), open = d.text.trim().length > 15;
  return (
    <form className="max-w-4xl rounded-xl bg-background p-5 text-foreground sm:p-7" onSubmit={async (e) => { e.preventDefault(); if (busy) return; setBusy(true); setError(""); try { await onAsk({ ...d, country: c.id }); } catch (x) { setError(x instanceof Error ? x.message : "Please try again."); } setBusy(false); }}>
      <label className="block text-[1.0625rem] font-bold">What is wrong?<textarea required minLength={30} maxLength={3000} rows={open ? 5 : 3} value={d.text} onChange={(e) => on("text")(e.target.value)} placeholder="Fever and headache for three days, and I vomit in the morning..." className={words} /></label>
      {open && <div className="mt-5 space-y-5">
        <div className="grid gap-5 sm:grid-cols-3"><label className="block text-base font-bold">Who is ill?<select value={d.who} onChange={(e) => on("who")(e.target.value)} className={field}><option value="me">I am</option><option value="child">My child</option><option value="other">Someone I care for</option></select></label><Pick need name="Age" list={AGES} value={d.age} set={on("age")} /><Pick name="Sex" list={["Woman", "Man"]} value={d.sex} set={on("sex")} /></div>
        {d.sex === "Woman" && <label className="flex items-center gap-3 text-base font-bold"><input type="checkbox" checked={d.pregnant} onChange={(e) => on("pregnant")(e.target.checked)} className="h-5 w-5 accent-[hsl(var(--primary))]" />Pregnant, or gave birth in the last six weeks</label>}
        <div className="grid gap-5 sm:grid-cols-2"><Pick name="Since when?" list={SINCE} value={d.since} set={on("since")} /><Pick name="Where now?" list={PLACES} value={d.place} set={on("place")} />
          <label className="block text-base font-bold">Medicines taken now<input maxLength={300} value={d.medicines} onChange={(e) => on("medicines")(e.target.value)} className={field} /></label><label className="block text-base font-bold">Illnesses and allergies<input maxLength={300} value={d.illnesses} onChange={(e) => on("illnesses")(e.target.value)} className={field} /></label></div>
        <fieldset><legend className="text-base font-bold">Who can read it?</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{([[false, Lock, "Only doctors", "You and the health professionals we checked"], [true, Users, "Everyone", "Others with the same problem learn from it"]] as const).map(([v, Icon, t, s]) => <button key={t} type="button" aria-pressed={d.all === v} onClick={() => on("all")(v)} className={cn("flex gap-3 rounded-lg border px-4 py-3 text-left", d.all === v ? "border-primary bg-primary/10" : "hx-line")}><Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden /><span><span className="block font-bold">{t}</span><span className="block text-[0.9375rem] text-foreground/70">{s}</span></span></button>)}</div><p className="mt-2 text-[0.9375rem] text-foreground/70">Your name is never shown.</p></fieldset>
      </div>}
      {error && <div className="mt-5"><Say>{error}</Say></div>}
      <button type="submit" disabled={busy || !open} className={cn(solid, "mt-5 h-12 px-8 text-[1.0625rem]")}>{busy ? "Sending" : signedIn ? "Ask" : "Sign in and ask"}</button>
    </form>
  );
}

/** The quick answer: what it could be, and what to do until somebody sees you. */
export function QuickAnswer({ ai }: { ai: Ai }) {
  return (
    <section>
      <p className="text-base font-bold text-primary">Quick answer by AI</p>
      <p className="hx mt-1.5 text-[1.35rem] leading-snug">{ai.short}</p>
      <ol className="mt-5 divide-y divide-foreground/10 border-y hx-line">{ai.causes.map((c, i) => <li key={c.name} className="grid grid-cols-[2rem_1fr] py-4"><span className="hx text-[1.25rem] text-primary">{i + 1}</span><div><h3 className="text-[1.125rem] font-bold">{c.to ? <Link to={c.to} className="text-primary hover:underline">{c.name}</Link> : c.name}</h3><p className="mt-0.5 text-[1.0625rem] leading-relaxed">{c.why}</p>{c.check && <p className="mt-1 text-base text-foreground/70">What settles it: {c.check}</p>}</div></li>)}</ol>
      <div className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2">
        {ai.danger.length > 0 && <div className="border-l-[3px] border-[#b3261e] pl-4"><h3 className="font-bold">Go to hospital at once if</h3><ul className="mt-1.5 space-y-1 text-base">{ai.danger.map((x) => <li key={x}>{x}</li>)}</ul></div>}
        {ai.now.length > 0 && <div className="border-l-[3px] border-primary pl-4"><h3 className="font-bold">Until you are seen</h3><ul className="mt-1.5 space-y-1 text-base">{ai.now.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      </div>
      <p className="mt-5 text-[0.9375rem] text-foreground/65">AI can be wrong. It names no medicines, because nobody has examined you.</p>
    </section>
  );
}
export function HowSoon({ level }: { level: number }) { return level === 3 ? <EmergencyBar /> : <p className="border-l-[3px] border-primary pl-4 text-[1.0625rem]"><strong>{SOON[level].title}.</strong> {SOON[level].text}</p>; }

export function DoctorAnswer({ a, mine, onHelped }: { a: Reply; mine?: boolean; onHelped: (yes: boolean) => void }) {
  return (
    <article className="rounded-xl border hx-line p-5 sm:p-6">
      <div className="flex items-start gap-3"><BadgeCheck className="mt-0.5 h-6 w-6 shrink-0 text-primary" aria-hidden /><p><span className="block text-[1.0625rem] font-bold">{a.name}</span><span className="block text-[0.9375rem] text-foreground/70">{[a.cadre, a.workplace, `registration checked with ${a.regulator}`].filter(Boolean).join(", ")}</span></p></div>
      {a.likely && <p className="hx mt-4 text-[1.3rem] leading-snug">Most likely: {a.likely}</p>}
      <p className="mt-3 whitespace-pre-line text-[1.0625rem] leading-relaxed">{a.body}</p>
      {a.next_step && <p className="mt-3 text-[1.0625rem] leading-relaxed"><strong>Do next:</strong> {a.next_step}</p>}
      <p className="mt-3 text-base font-bold text-primary">{SOON[a.soon]?.title}</p>
      {mine && (a.helped === null ? <div className="mt-4 flex items-center gap-2.5"><span className="text-base">Did this help?</span><button type="button" className={cn(quiet, "h-9 px-4")} onClick={() => onHelped(true)}>Yes</button><button type="button" className={cn(quiet, "h-9 px-4")} onClick={() => onHelped(false)}>No</button></div> : <p className="mt-4 text-base text-foreground/70">{a.helped ? "You said this helped." : "You said this did not help."}</p>)}
    </article>
  );
}
export function AnswerForm({ id, done }: { id: string; done: () => void }) {
  const [likely, setLikely] = useState(""), [text, setText] = useState(""), [next, setNext] = useState(""), [soon, setSoon] = useState(1), [busy, setBusy] = useState(false), [error, setError] = useState("");
  return (
    <form className="space-y-5 rounded-xl hx-soft p-5 sm:p-6" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(""); try { await care.send({ do: "answer", id, likely, text, next, soon }); done(); } catch (x) { setError((x as Error).message); } setBusy(false); }}>
      <h2 className="hx text-[1.4rem]">Your answer</h2>
      <label className="block text-base font-bold">What is most likely<input maxLength={120} value={likely} onChange={(e) => setLikely(e.target.value)} className={field} /></label>
      <label className="block text-base font-bold">Why, in plain words<textarea required minLength={40} maxLength={3000} rows={6} value={text} onChange={(e) => setText(e.target.value)} className={words} /></label>
      <label className="block text-base font-bold">What to do next<input maxLength={400} value={next} onChange={(e) => setNext(e.target.value)} placeholder="Which test, and where to go" className={field} /></label>
      <label className="block text-base font-bold">How soon<select value={soon} onChange={(e) => setSoon(Number(e.target.value))} className={field}>{SOON.map((s: { short: string }, i: number) => <option key={s.short} value={i}>{s.short}</option>)}</select></label>
      {error && <Say>{error}</Say>}<button type="submit" disabled={busy} className={solid}>{busy ? "Sending" : "Send the answer"}</button>
    </form>
  );
}
/** A health professional asks to answer questions. Nobody answers before the number was looked up in the register. */
export function DoctorForm({ old, done }: { old: Doctor | null; done: () => void }) {
  const c = useCountry(), [d, setD] = useState({ name: old?.name ?? "", cadre: old?.cadre ?? "", country: old?.country || c.id, regulator: old?.regulator ?? "", reg_no: old?.reg_no ?? "", workplace: old?.workplace ?? "", about: old?.about ?? "" }), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const on = (k: keyof typeof d) => (e: { target: { value: string } }) => setD((x) => ({ ...x, [k]: e.target.value })), known = (REGISTERS as unknown as Record<string, [string, string, string][]>)[d.country] ?? [];
  return (
    <form className="max-w-3xl space-y-5" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(""); try { await care.send({ do: "join", ...d }); done(); } catch (x) { setError((x as Error).message); } setBusy(false); }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-base font-bold">Full name, as in the register<input required maxLength={80} autoComplete="name" value={d.name} onChange={on("name")} className={field} /></label>
        <label className="block text-base font-bold">Profession<select required value={d.cadre} onChange={on("cadre")} className={field}><option value="">Choose</option>{CADRES.map((x: string) => <option key={x}>{x}</option>)}</select></label>
        <label className="block text-base font-bold">Country of registration<select required value={d.country} onChange={on("country")} className={field}><option value="">Choose</option>{COUNTRIES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="block text-base font-bold">Registered with<input required minLength={3} maxLength={100} list="care-registers" value={d.regulator} onChange={on("regulator")} className={field} /><datalist id="care-registers">{known.map(([n, w]) => <option key={n} value={n}>{w}</option>)}</datalist></label>
        <label className="block text-base font-bold">Registration number<input required minLength={3} maxLength={40} value={d.reg_no} onChange={on("reg_no")} className={field} /></label>
        <label className="block text-base font-bold">Where you work<input maxLength={120} value={d.workplace} onChange={on("workplace")} className={field} /></label>
      </div>
      {error && <Say>{error}</Say>}<button type="submit" disabled={busy} className={cn(solid, "h-12 px-8")}>{busy ? "Sending" : "Send for checking"}</button>
    </form>
  );
}
export function QuestionList({ list, empty }: { list: Question[]; empty?: string }) {
  if (!list.length) return empty ? <p className="text-[1.0625rem] text-foreground/70">{empty}</p> : null;
  return <ul className="divide-y divide-foreground/10 border-y hx-line">{list.map((q) => <li key={q.id}><Link to={`/ask-a-doctor?q=${q.id}`} className="group grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[1fr_auto] sm:items-center"><span><span className="block text-[1.0625rem] font-bold leading-snug group-hover:text-primary group-hover:underline">{q.title}</span><span className="mt-0.5 block text-[0.9375rem] text-foreground/65">{[q.about.age, q.about.sex, ago(q.created_at)].filter(Boolean).join(", ")}</span></span><span className={cn("text-[0.9375rem] font-bold", q.answers ? "text-primary" : "text-foreground/60")}>{q.answers ? `${q.answers} doctor answer${q.answers > 1 ? "s" : ""}` : q.level === 3 ? "Urgent, waiting" : "Waiting for a doctor"}</span></Link></li>)}</ul>;
}
