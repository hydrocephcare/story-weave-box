import { useEffect } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ShareWrap, WrapFilm } from "@/components/WrapFilm";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import { WRAPS, cover, wrapOf } from "@/lib/wraps";

const n = (x: number) => x.toLocaleString("en-GB");

export default function WrapPage() {
  const { year } = useParams();
  const wrap = wrapOf(year);
  useEffect(() => {
    if (wrap) updateMetaTags({ title: `OmpathStudy Wrap ${wrap.year}: the Year in Numbers`, description: `How OmpathStudy grew in ${wrap.year}: ${n(wrap.notes)} notes, ${n(wrap.questions)} practice questions and ${n(wrap.topics)} topics. Watch the ${wrap.seconds}-second film.`, url: `${SITE_URL}/wrap/${wrap.year}`, image: SITE_URL + cover(wrap.year, true), type: "website" });
  }, [wrap]);
  if (!wrap) return <Navigate to="/wrap" replace />;
  const months = Object.entries(wrap.months) as [string, number][], most = Math.max(...months.map(([, v]) => v));
  const years = Object.entries(wrap.byYear) as [string, number][];
  const others = WRAPS.filter((w) => w.year !== wrap.year);
  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-8 sm:pt-12">
      <div className="grid items-end gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
        <div><h1 className="font-serif text-4xl font-bold leading-tight sm:text-5xl">OmpathStudy Wrap {wrap.year}</h1><p className="mt-3 max-w-2xl text-lg text-muted-foreground">Watch the year, then send it to your friends or put it on your status.</p></div>
        <ShareWrap wrap={wrap} />
      </div>
      <WrapFilm wrap={wrap} className="mt-8" />

      <section className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-16" aria-labelledby="wrap-notes">
        <div>
          <h2 id="wrap-notes" className="font-serif text-3xl font-bold">{n(wrap.notes)} notes</h2>
          <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{wrap.began.line} It was called {wrap.began.note}, and it went up on {wrap.began.date}. The chart shows when the notes on the site today were added.</p>
        </div>
        <div className="flex h-56 items-end gap-1.5 sm:gap-3" role="img" aria-label={`Notes added each month: ${months.map(([m, v]) => `${m} ${v}`).join(", ")}`}>
          {months.map(([m, v]) => <div key={m} className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-[13px] font-semibold"><span>{v}</span><div className={`w-full ${v === most ? "bg-[hsl(var(--highlight))]" : "bg-primary/70"}`} style={{ height: `${Math.max(1, (v / most) * 78)}%` }} /><span className="text-muted-foreground">{m}</span></div>)}
        </div>
      </section>

      <section className="mt-14 border-t border-border pt-10" aria-labelledby="wrap-questions">
        <h2 id="wrap-questions" className="font-serif text-3xl font-bold">{n(wrap.questions)} practice questions</h2>
        <p className="mt-3 max-w-2xl text-lg text-muted-foreground">They come in {n(wrap.sets)} sets. Sets for spot tests and weekly exams are counted in the total, not under a year.</p>
        <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-4">{years.map(([y, v]) => <div key={y} className="border-t-2 border-primary pt-3"><dt className="text-base text-muted-foreground"><Link to={`/mcqs?year=${encodeURIComponent(y)}`} className="hover:text-primary hover:underline">{y}</Link></dt><dd className="text-3xl font-bold tabular-nums">{n(v)}</dd></div>)}</dl>
        <p className="mt-6 text-lg">Beside them are <Link to="/flashcards" className="font-bold text-primary hover:underline">{n(wrap.decks)} flashcard decks</Link>, <Link to="/essays" className="font-bold text-primary hover:underline">{n(wrap.essays)} essay sets</Link> and <Link to="/topics" className="font-bold text-primary hover:underline">{n(wrap.topics)} topics</Link>.</p>
      </section>

      <section className="mt-14 border-t border-border pt-10" aria-labelledby="wrap-dates">
        <h2 id="wrap-dates" className="font-serif text-3xl font-bold">Dates to remember</h2>
        <dl className="mt-6 max-w-3xl divide-y divide-border">{wrap.moments.map(([when, what]) => <div key={when} className="grid gap-1 py-4 sm:grid-cols-[11rem_1fr]"><dt className="text-lg font-bold text-primary">{when}</dt><dd className="font-serif text-xl font-semibold">{what}</dd></div>)}</dl>
      </section>
      {others.length > 0 && <p className="mt-10 text-lg">Earlier years: {others.map((w) => <Link key={w.year} to={`/wrap/${w.year}`} className="mr-4 font-bold text-primary hover:underline">{w.year}</Link>)}</p>}
      <p className="mt-10 text-base text-muted-foreground">Counted from what was published on OmpathStudy on {new Date(wrap.published).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.</p>
    </main>
  );
}
