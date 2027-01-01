import { Link } from "react-router-dom";
import { topicPath, type TopicVersus as Versus } from "@/lib/topics";

const Side = ({ name, points }: { name: string; points: string[] }) => (
  <div className="min-w-0 py-4 first:pb-0 sm:py-5 sm:first:pb-5 sm:odd:pr-7 sm:even:border-l sm:even:border-border sm:even:pl-7">
    <p className="text-base font-bold text-primary sm:sr-only">{name}</p>
    {points.length === 1 ? <p className="mt-1 text-lg leading-relaxed sm:mt-0">{points[0]}</p> : <ul className="mt-1.5 space-y-2 sm:mt-0">{points.map((p) => <li key={p} className="relative pl-5 text-[17px] leading-relaxed before:absolute before:left-0 before:top-[0.7em] before:h-1.5 before:w-1.5 before:rounded-full before:bg-primary">{p}</li>)}</ul>}
  </div>
);
/** Two conditions that are mixed up, compared part by part. */
export default function TopicVersus({ vs }: { vs: Versus }) {
  return (
    <section id="compare" aria-label={`${vs.a.n} and ${vs.b.n} compared`} className="scroll-mt-28">
      <div className="sticky top-[var(--head,3.5rem)] z-10 hidden grid-cols-2 border-b-2 border-foreground bg-background sm:grid">
        {[vs.a, vs.b].map((t, i) => <h2 key={t.s} className={i ? "py-4 pl-7 font-serif text-2xl font-bold" : "py-4 pr-7 font-serif text-2xl font-bold"}><Link to={topicPath(t.s)} className="hover:text-primary hover:underline">{t.n}</Link></h2>)}
      </div>
      {vs.rows.map((r) => (
        <div key={r.h} className="border-b border-border pt-6">
          <h3 className="font-serif text-xl font-bold sm:text-[1.4rem]">{r.h}</h3>
          <div className="sm:grid sm:grid-cols-2"><Side name={vs.a.n} points={r.a} /><Side name={vs.b.n} points={r.b} /></div>
        </div>
      ))}
      <div className="mt-7 flex flex-wrap gap-3">{[vs.a, vs.b].map((t) => <Link key={t.s} to={topicPath(t.s)} className="rounded-xl border border-border px-5 py-3 text-base font-bold hover:border-primary hover:text-primary">Full notes on {t.n}</Link>)}</div>
    </section>
  );
}
