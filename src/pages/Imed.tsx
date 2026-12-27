import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, Check, ChevronDown, Circle } from "lucide-react";
import PageBand from "@/components/PageBand";
import { IMED, isPublished, linksFor } from "@/data/imed";
import { doneTopics, systemProgress, toggleTopic } from "@/lib/imedProgress";
import { useAuth } from "@/hooks/useAuth";
import DailyQuestion from "@/components/DailyQuestion";
import { completeReview, daysUntil, dueReviews, getExamDate, perDay, setExamDate, unfinished } from "@/lib/noteProgress";

/** /imed: Year 4 Internal Medicine, one folder per system. A tick means the topic is finished: ticked by you, or automatically after you read its note properly. */
export default function Imed() {
  const { user } = useAuth();
  const [open, setOpen] = useState<string | null>("respiratory");
  const [tick, setTick] = useState(0);
  const done = useMemo(() => doneTopics(user?.id), [user?.id, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const [exam, setExam] = useState(() => getExamDate(user?.id));
  const [q, setQ] = useState("");
  const [onlyLeft, setOnlyLeft] = useState(false);
  const place = useMemo(() => unfinished(user?.id), [user?.id, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const due = useMemo(() => dueReviews(user?.id), [user?.id, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = IMED.flatMap((sys) => sys.topics).filter((t) => isPublished(t) && !done.has(t.id));
  const rate = perDay(left.length, exam);
  const countdown = daysUntil(exam);
  const total = IMED.reduce((a, s) => a + s.topics.length, 0);
  const live = IMED.reduce((a, s) => a + s.topics.filter(isPublished).length, 0);

  const PRACTICE = [["/clinical/osce-2019", "Internal Medicine OSCEs 2019", "36 stations with photographs, X-rays, ECGs and model answers"], ["/clinical/osce-stations", "Picture stations", "Seven clinical-sign and imaging stations with model answers"], ["/notes/imed-cns-examination-complete-notes", "Nervous system examination", "Higher mental functions to gait, how to present, and viva questions"], ["/notes/imed-bedside-cardiovascular-examination-and-murmurs", "Bedside examination", "Cardiovascular, respiratory and abdominal examination"]];
  const filtering = Boolean(q.trim()) || onlyLeft;

  return (
    <main>
      <Helmet>
        <title>Year 4 Internal Medicine notes by system | Ompath Study</title>
        <meta name="description" content="Year 4 MBChB internal medicine, system by system: respiratory, cardiovascular, renal, infectious disease, gastroenterology, haematology, neurology, endocrine and rheumatology, with how every topic connects." />
        <link rel="canonical" href="https://www.ompathstudy.com/imed" />
      </Helmet>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Year 4", to: "/year/4" }, { label: "Internal medicine" }]}
        title="Internal medicine"
        lead={`${live} topics, system by system. A topic is ticked when you finish reading it, or when you tap its circle.`}
        search={{ value: q, onChange: setQ, placeholder: "Find a topic, for example meningitis" }}
        aside={<div className="w-full sm:w-72"><p className="flex justify-between text-sm"><span className="font-semibold">{done.size} finished</span><span className="text-white/75">{total} in all</span></p><div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[hsl(var(--highlight))]" style={{ width: `${total ? (done.size / total) * 100 : 0}%` }} /></div></div>}
      />
      <div className="mx-auto max-w-6xl px-5 py-7 sm:py-10">
        <section aria-label="Your study plan" className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-border pb-6">
          <label className="inline-flex flex-wrap items-center gap-3 font-semibold" htmlFor="imed-exam">My exam is on <input id="imed-exam" type="date" value={exam} onChange={(e) => { setExam(e.target.value); setExamDate(user?.id, e.target.value); }} className="h-10 rounded-lg border border-input bg-background px-3 text-sm font-normal" /></label>
          <p className="min-w-0 flex-1 basis-72 text-[15px] text-muted-foreground">{rate ? <><b className="text-foreground">{countdown} days</b> left for {left.length} topics: read <b className="text-foreground">{rate} a day</b>. Today: {left.slice(0, rate).map((t, i) => <span key={t.id}>{i ? ", " : ""}{t.note ? <Link to={`/notes/${t.note}`} className="font-semibold text-primary hover:underline">{t.name}</Link> : t.name}</span>)}.</> : "Set the date and you get the topics to read each day."}</p>
          <Link to="/notes/year-4-imed-revision-roadmap" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">Exam roadmap <ArrowRight className="h-4 w-4" aria-hidden /></Link>
        </section>

        {(place.length > 0 || due.length > 0) && (
          <div className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-2">
            {place.length > 0 && <section><h2 className="font-serif text-xl font-bold">Continue reading</h2><ul>{place.map((p) => <li key={p.slug}><Link to={`/notes/${p.slug}`} className="flex items-start justify-between gap-3 border-b border-border py-3 font-semibold hover:text-primary"><span className="min-w-0">{p.title}</span><span className="shrink-0 font-normal text-muted-foreground">{p.progress}%</span></Link></li>)}</ul></section>}
            {due.length > 0 && <section><h2 className="font-serif text-xl font-bold">Read these again</h2><ul>{due.slice(0, 5).map((r) => <li key={r.slug} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-3"><Link to={`/notes/${r.slug}`} className="font-semibold hover:text-primary">{r.title}</Link><button type="button" onClick={() => { completeReview(user?.id, r.slug); setTick((x) => x + 1); }} className="text-sm font-semibold text-primary hover:underline">Done</button></li>)}</ul></section>}
          </div>
        )}

        <div className="mt-9 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-serif text-2xl font-bold">Topics by system</h2>
          <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyLeft} onChange={(e) => setOnlyLeft(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" /> Only what I have not finished</label>
        </div>
        <div className="mt-3 border-t border-border">
          {IMED.map((s) => {
            const p = systemProgress(user?.id, s.topics);
            const shown = s.topics.filter((t) => (!q.trim() || t.name.toLowerCase().includes(q.trim().toLowerCase())) && (!onlyLeft || !done.has(t.id)));
            if (filtering && shown.length === 0) return null;
            const isOpen = filtering || open === s.id;
            return (
              <section key={s.id} className="border-b border-border">
                <button type="button" onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen} className="group flex w-full items-center gap-4 py-4 text-left">
                  <span className="min-w-0 flex-1"><span className="block font-serif text-xl font-bold group-hover:text-primary">{s.name}</span><span className="block text-[15px] text-muted-foreground">{s.blurb}</span></span>
                  <span className="shrink-0 text-sm text-muted-foreground"><b className="text-foreground">{p.done}</b> of {p.total}</span>
                  <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                </button>
                {isOpen && (
                  <ul className="grid gap-x-10 pb-6 md:grid-cols-2">
                    {(filtering ? shown : s.topics).map((t) => {
                      const ready = isPublished(t), finished = done.has(t.id), n = linksFor(t.id).length;
                      return (
                        <li key={t.id} className="flex items-center gap-3 border-t border-border py-3">
                          <button type="button" onClick={() => { toggleTopic(user?.id, t.id); setTick((x) => x + 1); }} aria-pressed={finished} aria-label={finished ? `Untick ${t.name}` : `Tick ${t.name} as finished`} className="shrink-0">
                            {finished ? <Check className="h-6 w-6 rounded-full bg-primary p-1 text-primary-foreground" aria-hidden /> : <Circle className="h-6 w-6 text-muted-foreground/50 hover:text-primary" aria-hidden />}
                          </button>
                          <span className="min-w-0 flex-1">
                            {ready && t.note ? <Link to={`/notes/${t.note}`} className="font-semibold hover:text-primary">{t.name}</Link> : <span className="font-semibold text-muted-foreground">{t.name}</span>}
                            <span className="block text-[13px] text-muted-foreground">{!ready ? "Being written" : n > 0 ? `Linked to ${n} other topic${n === 1 ? "" : "s"}` : "Note ready"}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>

        <section className="mt-12">
          <h2 className="font-serif text-2xl font-bold">At the bedside</h2>
          <ul className="mt-1 grid gap-x-10 md:grid-cols-2">{PRACTICE.map(([to, t, d]) => <li key={to}><Link to={to} className="group flex h-full items-center gap-4 border-b border-border py-4"><span className="min-w-0 flex-1"><span className="block font-semibold group-hover:text-primary">{t}</span><span className="block text-sm text-muted-foreground">{d}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/60 group-hover:text-primary" aria-hidden /></Link></li>)}</ul>
        </section>
        <DailyQuestion className="mt-10" />
      </div>
    </main>
  );
}
