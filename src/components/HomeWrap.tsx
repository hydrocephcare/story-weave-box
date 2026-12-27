import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { ShareWrap, WrapFilm } from "@/components/WrapFilm";
import { WRAPS } from "@/lib/wraps";

/** The film of the year on the home page, folded into one line. The film is only fetched when it is opened. */
export default function HomeWrap() {
  const [open, setOpen] = useState(false);
  const wrap = WRAPS[0];
  if (!wrap) return null;
  return (
    <section className="mx-auto max-w-6xl px-5 pt-10 sm:pt-14" aria-labelledby="home-wrap">
      <div className="overflow-hidden rounded-2xl bg-[hsl(var(--ink))] text-white">
        <h2 id="home-wrap">
          <button type="button" aria-expanded={open} aria-controls="home-wrap-film" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-white/[0.06] sm:px-7">
            <span><span className="block font-serif text-xl font-bold leading-tight sm:text-2xl">OmpathStudy Wrap {wrap.year}</span><span className="mt-0.5 block text-[15px] text-white/75">The year in a {wrap.seconds} second film</span></span>
            <ChevronDown className={`h-6 w-6 shrink-0 text-[hsl(var(--highlight))] transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
        </h2>
        {open && (
          <div id="home-wrap-film" className="grid items-center gap-7 border-t border-white/10 p-5 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] md:gap-10">
            <div>
              <p className="text-lg leading-relaxed text-white/80">{wrap.notes.toLocaleString("en-GB")} notes, {wrap.questions.toLocaleString("en-GB")} questions, and how it all started.</p>
              <div className="mt-5"><ShareWrap wrap={wrap} dark /></div>
              <Link to={`/wrap/${wrap.year}`} className="mt-5 inline-block text-base font-bold text-white underline underline-offset-4 hover:text-[hsl(var(--highlight))]">See the year in numbers</Link>
            </div>
            <WrapFilm wrap={wrap} />
          </div>
        )}
      </div>
    </section>
  );
}
