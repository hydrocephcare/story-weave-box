import { Link } from "react-router-dom";
import { ShareWrap, WrapFilm } from "@/components/WrapFilm";
import { WRAPS } from "@/lib/wraps";

/** The film of the year on the home page. The newest one stays until the next is made. */
export default function HomeWrap() {
  const wrap = WRAPS[0];
  if (!wrap) return null;
  return (
    <section className="mx-auto max-w-6xl px-5 pt-14 sm:pt-20" aria-labelledby="home-wrap">
      <div className="grid items-center gap-8 overflow-hidden rounded-2xl bg-[hsl(var(--ink))] p-6 text-white sm:p-9 md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] md:gap-10">
        <div>
          <h2 id="home-wrap" className="font-serif text-3xl font-bold leading-tight sm:text-4xl">OmpathStudy Wrap {wrap.year}</h2>
          <p className="mt-3 text-lg leading-relaxed text-white/80">The year in {wrap.seconds} seconds: {wrap.notes.toLocaleString("en-GB")} notes, {wrap.questions.toLocaleString("en-GB")} questions, and how it all started.</p>
          <div className="mt-6"><ShareWrap wrap={wrap} dark /></div>
          <Link to={`/wrap/${wrap.year}`} className="mt-5 inline-block text-base font-bold text-white underline underline-offset-4 hover:text-[hsl(var(--highlight))]">See the year in numbers</Link>
        </div>
        <WrapFilm wrap={wrap} />
      </div>
    </section>
  );
}
