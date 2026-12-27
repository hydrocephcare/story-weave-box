import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import PageBand from "@/components/PageBand";
import { CARD_PAGES } from "@/lib/cardPages";
import { srs, streak, useSrs, type Grade } from "@/lib/srs";
import { cn } from "@/lib/utils";

/** /review: the flashcards you made from pages, shown when they are due. Rate how well you remembered and the next one comes back sooner or later. */
export default function Review() {
  const all = useSrs();
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const due = useMemo(() => srs.due(), [all, done]); // eslint-disable-line react-hooks/exhaustive-deps
  const card = due[0];
  const s = streak.get();
  const rate = (g: Grade) => { if (!card) return; srs.grade(card.id, g); setShown(false); setDone((n) => n + 1); };
  const next = (g: Grade) => ({ 0: "10 min", 1: "1 day", 2: "soon", 3: "days" }[g]);

  return (
    <main>
      <Helmet><title>Daily review | Ompath Study</title><meta name="description" content="Review the flashcards you made from your notes: the ones you are about to forget come first." /><meta name="robots" content="noindex" /></Helmet>
      <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "Flashcards", to: "/flashcards" }, { label: "Cards you made" }]} title="Cards you made"
        lead={`${all.length} card${all.length === 1 ? "" : "s"}, ${due.length} due now. ${s.n ? `${s.n} day streak${s.today ? ", kept for today." : ". Review a card to keep it."}` : "The ones you are about to forget come first."}`} links={CARD_PAGES} here="/review" />
      <section className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
      <div className="max-w-3xl">
        {all.length === 0 ? (
          <div>
            <h2 className="font-serif text-2xl font-bold">No cards yet</h2>
            <p className="mt-2 text-[17px] leading-relaxed text-foreground/80">Open any note or topic page and tap <strong>Make flashcards</strong>. Eight cards from that page appear here, and come back just before you would forget them.</p>
            <Link to="/topics" className="mt-5 inline-flex items-center rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground">Browse topics</Link>
          </div>
        ) : !card ? (
          <div>
            <h2 className="font-serif text-2xl font-bold">All done for now</h2>
            <p className="mt-2 text-[17px] leading-relaxed text-foreground/80">Nothing is due. {done ? `You reviewed ${done} card${done === 1 ? "" : "s"} this session.` : ""} The next ones come back later today or tomorrow.</p>
          </div>
        ) : (
          <div>
            <p className="text-sm font-semibold text-muted-foreground">{card.title}</p>
            <p className="mt-3 font-serif text-[1.7rem] font-bold leading-snug sm:text-3xl">{card.q}</p>
            {shown ? (
              <>
                <p className="mt-6 text-[18px] leading-relaxed text-foreground/90">{card.a}</p>
                <p className="mt-8 text-sm font-semibold text-muted-foreground">How well did you remember it?</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {([[0, "Again"], [1, "Hard"], [2, "Good"], [3, "Easy"]] as [Grade, string][]).map(([g, label]) => (
                    <button key={g} type="button" onClick={() => rate(g)} className={cn("h-12 min-w-[5.5rem] rounded-xl border px-5 text-sm font-bold transition active:scale-[.97]", g === 2 ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/60")}>{label}<span className="block text-xs font-medium opacity-70">{next(g)}</span></button>
                  ))}
                </div>
                <Link to={card.path} className="mt-6 inline-block text-sm font-bold text-primary hover:underline">Open the page this came from</Link>
              </>
            ) : (
              <button type="button" onClick={() => setShown(true)} className="mt-8 h-12 rounded-xl bg-primary px-8 font-bold text-primary-foreground active:scale-[.97]">Show the answer</button>
            )}
          </div>
        )}
      </div>
      </section>
    </main>
  );
}
