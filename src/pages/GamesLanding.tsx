import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Brain, Pill, Stethoscope, Users } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";

const MODES = [
  {
    icon: Brain,
    title: "Daily clinical quizzes",
    description: "Test recall and clinical reasoning with a fresh set of single-best-answer questions.",
  },
  {
    icon: Stethoscope,
    title: "Case challenges",
    description: "Work through patient scenarios, interpret findings and choose the next best step.",
  },
  {
    icon: Pill,
    title: "Pharmacology games",
    description: "Practise drug classes, mechanisms, adverse effects and safe prescribing principles.",
  },
];

export default function GamesLanding() {
  useEffect(() => {
    updateMetaTags({
      title: "Daily Medical Learning Games | OmpathStudy",
      description: "Play daily medical quizzes, clinical case challenges and pharmacology games across Years 1–6. Sign in to play and challenge friends.",
    });
  }, []);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">OmpathStudy · Daily practice</p>
        <h1 className="mt-3 font-serif text-4xl font-bold tracking-tight sm:text-5xl">Learn medicine by playing</h1>
        <p className="mt-5 text-base leading-7 text-muted-foreground sm:text-lg">
          Short, clinically focused games turn revision into active practice. New daily challenges rotate across
          academic Years 1–6, with quizzes, clinical cases and pharmacology rounds.
        </p>
        <Link to="/friend-zone" className="mt-7 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground transition hover:opacity-90">
          Play daily games <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>

      <section className="mt-12 grid gap-4 md:grid-cols-3" aria-label="Daily game modes">
        {MODES.map(({ icon: Icon, title, description }) => (
          <article key={title} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="h-5 w-5" aria-hidden />
            </div>
            <h2 className="mt-4 text-lg font-bold">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
          </article>
        ))}
      </section>

      <section className="mt-10 rounded-2xl border border-border bg-muted/30 p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <Users className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <div>
            <h2 className="font-semibold">Play alone or challenge a friend</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Sign in to open the daily game room, track your progress and invite a friend to answer the same questions.
              These games support learning and do not replace clinical supervision or current clinical guidelines.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
