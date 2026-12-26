import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Brain, Gamepad2, HelpCircle, Image as ImageIcon, Layers, Link2, ListOrdered, MousePointerClick, Pill, Shuffle, SpellCheck, Stethoscope, Type, Zap, type LucideIcon } from "lucide-react";
import PageBand from "@/components/PageBand";
import { updateMetaTags } from "@/lib/seo";
import { GAMES } from "@/lib/zoneGames";
import type { ZoneGame } from "@/lib/zone";

const ICON: Record<ZoneGame, LucideIcon> = { quiz: Brain, lightning: Zap, flash: Layers, pairs: Link2, hangman: SpellCheck, scramble: Type, odd: HelpCircle, sequence: ListOrdered, image: ImageIcon, case: Stethoscope, drug: Pill, nameit: Gamepad2, catch: MousePointerClick, mixed: Shuffle };
const GROUPS: { name: string; games: ZoneGame[] }[] = [
  { name: "Against the clock", games: ["quiz", "lightning", "flash", "catch", "mixed"] },
  { name: "Words and meanings", games: ["pairs", "hangman", "scramble", "nameit", "odd"] },
  { name: "Think like a doctor", games: ["case", "drug", "sequence", "image"] },
];

/** /games: every game there is, each one a tap away. */
export default function GamesLanding() {
  useEffect(() => {
    updateMetaTags({
      title: "Daily Medical Learning Games | OmpathStudy",
      description: "Play daily medical quizzes, clinical case challenges and pharmacology games across Years 1–6. Sign in to play and challenge friends.",
    });
  }, []);
  return (
    <main>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Games" }]}
        title="Learn medicine by playing"
        lead="Pick a game, choose any topic, and play alone or send a friend the code. New games are set every day for each year."
        aside={<Link to="/friend-zone" className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 font-bold text-[hsl(var(--ink))] hover:bg-white/90">Play today's games <ArrowRight className="h-4 w-4" aria-hidden /></Link>}
      />
      <div className="mx-auto max-w-6xl px-5 py-8 sm:py-10">
        {GROUPS.map((g) => (
          <section key={g.name} className="mb-10 last:mb-0">
            <h2 className="font-serif text-2xl font-bold">{g.name}</h2>
            <ul className="mt-1 grid gap-x-10 md:grid-cols-2">
              {g.games.map((id) => { const Icon = ICON[id]; return (
                <li key={id}>
                  <Link to={`/friend-zone?game=${id}`} className="group flex h-full items-center gap-4 border-b border-border py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-6 w-6" aria-hidden /></span>
                    <span className="min-w-0 flex-1"><span className="block font-semibold group-hover:text-primary">{GAMES[id].label}</span><span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{GAMES[id].blurb.replace(" (AI-made)", "")}</span></span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/60 group-hover:text-primary" aria-hidden />
                  </Link>
                </li>
              ); })}
            </ul>
          </section>
        ))}
        <p className="text-sm text-muted-foreground">You need to sign in to play, so your score and your friends are kept. Games help you learn; they do not replace clinical teaching.</p>
      </div>
    </main>
  );
}
