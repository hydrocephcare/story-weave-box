import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnswerForm, AskForm, DoctorAnswer, DoctorForm, EMPTY, HowSoon, QuestionList, QuickAnswer, ago, care, type Ai, type Doctor, type Draft, type Question, type Reply } from "@/components/health/CareParts";
import HealthShell, { More, Part, quiet, solid, wrap } from "@/components/health/HealthShell";
import { CARE_FAQ } from "@/health/careFaq.js";
import { signInAt, useMember } from "@/lib/member";
import { cn } from "@/lib/utils";

const DRAFT = "ompath:ask-draft";
const saved = (): Draft => { try { return { ...EMPTY, ...JSON.parse(sessionStorage.getItem(DRAFT) ?? "{}") }; } catch { return EMPTY; } };
type Home = { in: boolean; open: Question[]; mine: Question[]; doctor: Doctor | null; waiting: Question[]; doctors: number };
/** The main site and the health site each have their own way to the sign-in page. */
const signIn = (path: string, go: (to: string) => void) => { const to = signInAt(path); if (to.startsWith("http")) window.location.assign(to); else go(to); };

export default function AskDoctor() {
  const [params] = useSearchParams(), id = params.get("q");
  if (id) return <OneQuestion key={id} id={id} />;
  return params.get("doctor") ? <ForDoctors /> : <Ask />;
}

function Ask() {
  const go = useNavigate(), member = useMember(), [home, setHome] = useState<Home | null>(null);
  useEffect(() => { let on = true; care.get().then((h) => on && setHome(h)).catch(() => undefined); return () => { on = false; }; }, [member]);
  const ask = async (d: Draft & { country: string }) => {
    try { sessionStorage.setItem(DRAFT, JSON.stringify(d)); } catch { /* the words stay on the page */ }
    if (!member) return signIn("/ask-a-doctor", go);
    try { const { id } = await care.send({ do: "ask", ...d }); try { sessionStorage.removeItem(DRAFT); } catch { /* nothing kept */ } go(`/ask-a-doctor?q=${id}`); window.scrollTo(0, 0); }
    catch (e) { if ((e as { status?: number }).status === 401) return signIn("/ask-a-doctor", go); throw e; }
  };
  return (
    <HealthShell path="/ask-a-doctor" about="my question" title="Ask a doctor" lead={home && !home.doctors ? "Say what you feel. You see at once what it could be and how soon to be seen. Health professionals are joining now, so their answers can take longer." : "Say what you feel. You see at once what it could be, and then a registered health professional can answer you."} hero={<AskForm start={saved()} signedIn={Boolean(member)} onAsk={ask} />}>
      {home && home.mine.length > 0 && <Part title="Your questions"><QuestionList list={home.mine} /></Part>}
      {home && home.waiting.length > 0 && <Part soft title="Waiting for you" side={<More to="/ask-a-doctor?doctor=1">All of them</More>}><QuestionList list={home.waiting.slice(0, 5)} /></Part>}
      {home && home.open.length > 0 && <Part title="What others asked"><QuestionList list={home.open} /></Part>}
      <Part soft title="Questions people ask"><div className="grid gap-x-14 gap-y-7 md:grid-cols-2">{CARE_FAQ.map((f) => <section key={f.q}><h3 className="hx text-[1.2rem]">{f.q}</h3><p className="mt-1.5 text-[1.0625rem] leading-relaxed text-foreground/85">{f.a}</p></section>)}</div></Part>
      <Part title="Are you a health professional?" lead="Answer a few questions a week. Your name, profession and workplace stand under every answer."><More to="/ask-a-doctor?doctor=1">{home?.doctor ? "Your page" : "Start answering"}</More></Part>
    </HealthShell>
  );
}

function ForDoctors() {
  const go = useNavigate(), member = useMember(), [home, setHome] = useState<Home | null>(null), [failed, setFailed] = useState(""), [edit, setEdit] = useState(false);
  const load = useCallback(() => { setEdit(false); care.get().then(setHome).catch((e: Error) => setFailed(e.message)); }, []);
  useEffect(load, [load, member]);
  const d = home?.doctor;
  return (
    <HealthShell path="/ask-a-doctor" about="answering questions" contact={false} here="For health professionals" title={d?.status === "verified" ? `Welcome, ${d.name}` : "Answer people who need you"} lead={d?.status === "verified" ? "The people of your country come first, then the ones who wait longest." : "For registered doctors, dentists, clinical officers, nurses, pharmacists and other health professionals."}>
      <div className={cn(wrap, "py-10")}>
        {failed ? <p className="text-[1.0625rem]">{failed}</p> : !home ? <div className="h-64 animate-pulse rounded-xl bg-foreground/[0.06]" aria-label="Loading" /> : !home.in ? <><p className="max-w-2xl text-[1.0625rem] leading-relaxed">Sign in, then give your registration number. We look it up in the register before you can answer.</p><button type="button" className={cn(solid, "mt-5")} onClick={() => signIn("/ask-a-doctor?doctor=1", go)}>Sign in</button></>
          : d?.status === "verified" ? <QuestionList list={home.waiting} empty="Nobody is waiting now. You get a notice when somebody asks." />
          : d && !edit ? <div className="max-w-2xl"><h2 className="hx text-[1.5rem]">{d.status === "pending" ? "We are checking your registration" : "We could not find your registration"}</h2><p className="mt-2 text-[1.0625rem] leading-relaxed">{d.status === "pending" ? `${d.regulator}, number ${d.reg_no}. You get a notice as soon as it is done.` : "Check the name and the number, and send them again."}</p><button type="button" className={cn(quiet, "mt-5")} onClick={() => setEdit(true)}>Change what I sent</button></div>
          : <DoctorForm old={d ?? null} done={load} />}
      </div>
    </HealthShell>
  );
}

function OneQuestion({ id }: { id: string }) {
  const go = useNavigate(), member = useMember(), [data, setData] = useState<{ question: Question; answers: Reply[]; doctor: string } | null>(null), [failed, setFailed] = useState<{ text: string; sign: boolean } | null>(null), [thinking, setThinking] = useState(false), [slow, setSlow] = useState(""), [more, setMore] = useState(""), [sure, setSure] = useState(false), [told, setTold] = useState(false), once = useRef(false);
  const load = useCallback(() => care.get(`?q=${id}`).then((d) => { setFailed(null); setData(d); return d as { question: Question }; }).catch((e: Error & { status?: number }) => { setFailed({ text: e.message, sign: e.status === 401 }); return null; }), [id]);
  const think = useCallback(() => { setThinking(true); setSlow(""); care.send({ do: "think", id }).then(({ ai }: { ai: Ai }) => setData((d) => d && { ...d, question: { ...d.question, ai, level: Math.max(d.question.level, ai.soon) } })).catch((e: Error) => setSlow(e.message)).finally(() => setThinking(false)); }, [id]);
  useEffect(() => { void load().then((d) => { if (d?.question.mine && !d.question.ai && !once.current) { once.current = true; think(); } }); }, [load, think, member]);
  const q = data?.question;
  if (failed) return <HealthShell path="/ask-a-doctor" title={failed.sign ? "Sign in to read this" : "This question cannot be opened"} lead={failed.text} contact={false}><div className={cn(wrap, "py-10")}>{failed.sign ? <button type="button" className={solid} onClick={() => signIn(`/ask-a-doctor?q=${id}`, go)}>Sign in</button> : <More to="/ask-a-doctor">Ask a doctor</More>}</div></HealthShell>;
  if (!q) return <HealthShell path="/ask-a-doctor" title="Opening the question" contact={false}><div className={cn(wrap, "space-y-4 py-10")} aria-label="Loading">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-foreground/[0.06]" />)}</div></HealthShell>;
  const a = q.about, facts = [["Who", { child: "A child of the writer", other: "Someone they care for" }[a.who] ?? ""], ["Age", a.age], ["Sex", a.sex && (a.pregnant ? "Woman, pregnant" : a.sex)], ["Since", a.since], ["Where", a.place], ["Medicines", a.medicines], ["Illnesses", a.illnesses]].filter((x) => x[1]);
  return (
    <HealthShell path="/ask-a-doctor" crumb={{ to: "/ask-a-doctor", label: "Ask a doctor" }} here={q.mine ? "Your question" : "Question"} about="my question" title={q.title} lead={`Asked ${ago(q.created_at)}. ${q.open_to_all ? "Everyone can read it." : "Only you and checked health professionals can read it."}`}>
      <div className={cn(wrap, "grid gap-x-12 gap-y-9 py-9 lg:grid-cols-[minmax(0,1fr)_20rem]")}>
        <div className="min-w-0 space-y-9">
          <HowSoon level={q.level} />
          {data.answers.length > 0 && <section><h2 className="hx text-[1.5rem]">{data.answers.length === 1 ? "A professional answered" : `${data.answers.length} professionals answered`}</h2><div className="mt-4 space-y-4">{data.answers.map((x) => <DoctorAnswer key={x.id} a={x} mine={q.mine} onHelped={(yes) => { setData((d) => d && { ...d, answers: d.answers.map((y) => (y.id === x.id ? { ...y, helped: yes } : y)) }); void care.send({ do: "helped", id, answer: x.id, yes }).catch(() => undefined); }} />)}</div></section>}
          {q.ai ? <QuickAnswer ai={q.ai} /> : thinking ? <section aria-live="polite"><h2 className="hx text-[1.4rem]">Looking at what fits</h2><div className="mt-4 space-y-3">{[92, 78, 85, 60].map((w) => <div key={w} className="h-4 animate-pulse rounded bg-foreground/10" style={{ width: `${w}%` }} />)}</div></section> : slow && <p className="text-[1.0625rem]">{slow} <button type="button" className="font-bold text-primary hover:underline" onClick={think}>Try again</button></p>}
          {!data.answers.length && q.mine && <p className="rounded-xl hx-soft px-5 py-4 text-[1.0625rem]"><strong>Your question is with the doctors.</strong> You get a notice when one answers. Do not wait for it if you feel worse.</p>}
          {data.doctor === "verified" && !q.mine && <AnswerForm id={id} done={() => void load()} />}
        </div>
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <section className="rounded-xl border hx-line p-5"><h2 className="font-bold">{q.mine ? "What you wrote" : "In their words"}</h2><p className="mt-2 whitespace-pre-line text-base leading-relaxed">{q.body}</p><dl className="mt-4 space-y-1.5 border-t hx-line pt-4 text-[0.9375rem]">{facts.map(([k, v]) => <div key={String(k)} className="flex justify-between gap-4"><dt className="text-foreground/65">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}</dl></section>
          {q.ai && q.ai.ask.length > 0 && q.mine && <section className="rounded-xl bg-[hsl(var(--ink))] p-5 text-white dark:bg-white/[0.07]"><h2 className="font-bold">This would help the doctor</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-base">{q.ai.ask.map((x) => <li key={x}>{x}</li>)}</ul></section>}
          {q.mine && <form onSubmit={(e) => { e.preventDefault(); void care.send({ do: "add", id, text: more }).then(() => { setMore(""); void load(); }).catch((x: Error) => setSlow(x.message)); }}><label className="block text-base font-bold">Add something<textarea rows={3} required minLength={5} maxLength={1500} value={more} onChange={(e) => setMore(e.target.value)} className="mt-1.5 w-full rounded-lg border hx-line bg-background px-4 py-3 text-base font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" /></label><button type="submit" className={cn(quiet, "mt-2.5")}>Add</button></form>}
          {q.mine ? (sure ? <div><p className="text-base">Delete the question and every answer? This cannot be undone.</p><div className="mt-2.5 flex gap-2"><button type="button" className={cn(solid, "bg-[#b3261e] hover:bg-[#8c1d18]")} onClick={() => void care.send({ do: "remove", id }).then(() => go("/ask-a-doctor")).catch((x: Error) => setSlow(x.message))}>Delete</button><button type="button" className={quiet} onClick={() => setSure(false)}>Keep it</button></div></div> : <button type="button" className="text-base font-bold text-[#b3261e] hover:underline dark:text-red-400" onClick={() => setSure(true)}>Delete this question</button>)
            : member && q.open_to_all && <button type="button" disabled={told} className="text-base font-bold text-foreground/65 hover:underline" onClick={() => { setTold(true); void care.send({ do: "report", id }).catch(() => undefined); }}>{told ? "Thank you, we will look at it" : "Report this question"}</button>}
        </aside>
      </div>
    </HealthShell>
  );
}
