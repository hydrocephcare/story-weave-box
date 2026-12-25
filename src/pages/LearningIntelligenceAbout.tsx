import { useEffect } from "react";
import { Link } from "react-router-dom";
import { BarChart3, Download, Lock, RefreshCw, ToggleRight } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";

const BENEFITS = [
  { icon: BarChart3, title: "See which topics need work", text: "Your Anki ratings are turned into a plain list: Needs work, Shaky, Steady. Each verdict shows its evidence, for example 8 of 20 reviews rated Again." },
  { icon: RefreshCw, title: "A weekly nudge, every Thursday", text: "Each Thursday at midnight (Nairobi time) you get a short summary of the topics worth revisiting, so revision starts from data instead of guesswork." },
  { icon: ToggleRight, title: "You are in control", text: "It is off until you switch it on. Turn it off any time and every linked computer is unlinked. Download or erase your data whenever you like." },
  { icon: Lock, title: "Private by design", text: "Only ratings and timings are sent: deck, rating, interval and time taken. Your card text and notes never leave your computer. Only you can see your profile." },
];
const STEPS = [
  "Install Anki Card Maker 1.0.2 or newer and keep Anki open with the AnkiConnect add-on.",
  "Sign in to OmpathStudy, open Learning, and agree to turn it on.",
  "Press Get a pairing code, then type it into the Learning page of Card Maker and press Link.",
  "Choose the decks to include (sub-decks come along) and press Sync now. Do it after each study session.",
];

export default function LearningIntelligenceAbout() {
  useEffect(() => {
    updateMetaTags({
      title: "Learning Intelligence: turn your Anki reviews into a revision plan | OmpathStudy",
      description: "Link Anki to OmpathStudy to see which medical topics need work. Opt-in, private, ratings only, and you can switch it off any time.",
    });
  }, []);
  return (
    <main className="mx-auto max-w-3xl space-y-10 px-4 py-10 sm:px-6">
      <header className="space-y-3">
        <p className="text-sm font-medium text-teal-700">New · Anki + OmpathStudy</p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Let your Anki reviews tell you what to revise</h1>
        <p className="text-lg text-muted-foreground">Study as you already do. Link Anki once, and OmpathStudy shows which topics are slipping, with the reason, so your next session goes where it counts.</p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link to="/learning" className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white">Turn it on</Link>
          <Link to="/anki-card-maker" className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium"><Download className="h-4 w-4" /> Get Anki Card Maker</Link>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        {BENEFITS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-xl border bg-card p-5">
            <Icon className="h-5 w-5 text-teal-600" />
            <h2 className="mt-3 font-semibold">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className="text-xl font-semibold">How to set it up</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">{STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
        <p className="mt-4 text-sm text-muted-foreground">Studying on your phone? Reviews from AnkiDroid or AnkiMobile count too: let your phone sync with Anki, sync Anki on your laptop, then press Sync now. The linking itself needs a computer.</p>
      </section>

      <section className="rounded-xl border bg-muted/40 p-5 text-sm">
        <h2 className="font-semibold">An honest note</h2>
        <p className="mt-1 text-muted-foreground">Anki ratings show how recall felt, not how well you understand a topic. Treat the profile as a guide for where to look, not a grade. Topics with fewer than 10 reviews are marked "not enough data" instead of guessed.</p>
      </section>
    </main>
  );
}
