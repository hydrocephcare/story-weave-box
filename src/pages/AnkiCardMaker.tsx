import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Brain, Download, FileText, FolderOpen, KeyRound, Layers, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { updateMetaTags } from "@/lib/seo";
import { ANKI_FAQ } from "./AnkiForMedicalStudents";

const REPO = "https://github.com/hydrocephcare/anki-card-maker";
const INSTALLER_URL = `${REPO}/releases/download/v1.0.0/AnkiCardMaker-Setup.exe`;
const ZIP_URL = `${REPO}/releases/latest/download/AnkiCardMaker-app.zip`;

const FEATURES = [
  { icon: FileText, title: "Any lecture file", text: "Drop in PDFs, PowerPoints and Word documents. It reads the text and the slides." },
  { icon: Brain, title: "Worksheet-style cards", text: "Concept cards with structured questions, plus cloze cards for the key facts." },
  { icon: Layers, title: "Straight into Anki", text: "Cards are created in your own Anki, in the deck you choose, with tags and the source slide." },
  { icon: FolderOpen, title: "Whole folders", text: "Point it at a folder of lectures and let it work through them in one batch." },
  { icon: KeyRound, title: "Your own AI keys", text: "Use free keys from Groq, Gemini and others. No subscription to us, and your keys stay on your PC." },
  { icon: RefreshCw, title: "Updates itself", text: "Open the Updates tab to check for a new version. It downloads, installs and restarts." },
];

const STEPS = [
  { title: "Install Anki and AnkiConnect", text: "If you already use Anki, add the AnkiConnect add-on (code 2055492159) and restart Anki." },
  { title: "Download and run the installer", text: "It puts Anki Card Maker on your PC and adds a desktop shortcut." },
  { title: "Add a free AI key", text: "Open the AI and keys page. It has links to get a free key and a button to test it." },
  { title: "Drop in a lecture and press Generate", text: "Your cards appear in Anki a few minutes later." },
];

export default function AnkiCardMaker() {
  useEffect(() => {
    updateMetaTags({
      title: "Anki Card Maker: turn lectures into Anki flashcards",
      description:
        "A free Windows app that turns your PDFs, slides and notes into Anki flashcards in minutes. Built by a medical student for medical students.",
      url: "https://www.ompathstudy.com/anki-card-maker",
      keywords: ["Anki card maker", "make Anki cards from PDF", "Anki flashcard generator", "AI Anki cards free", "PDF to Anki", "PowerPoint to Anki", "Anki for medical students"],
      jsonLd: [
        { "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Anki Card Maker", applicationCategory: "EducationalApplication", operatingSystem: "Windows 10, Windows 11", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, description: "A free Windows app that turns PDFs, slides and notes into Anki flashcards." },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: ANKI_FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      ],
    });
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-5 py-12 sm:py-16">
      <section className="text-center">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Free tool for medical students</p>
        <h1 className="mt-3 font-serif text-4xl font-bold leading-tight text-foreground sm:text-5xl">
          Turn your lectures into Anki cards
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Anki Card Maker reads your PDFs, slides and notes and builds proper study cards in your own Anki. It was built by a
          medical student who was tired of making cards by hand.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg">
            <a href={INSTALLER_URL} rel="noopener">
              <Download className="mr-2 h-5 w-5" /> Download for Windows
            </a>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href={REPO} target="_blank" rel="noopener noreferrer">
              View source on GitHub
            </a>
          </Button>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          Windows 10 or 11. Needs the free Anki app. The installer is about 12 MB, and the app downloads when you run it.
        </p>
      </section>

      <section className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="h-5 w-5" />
            </div>
            <h2 className="mt-3 text-base font-bold text-foreground">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>

      <section className="mt-14">
        <h2 className="text-center font-serif text-3xl font-bold text-foreground">Set up in four steps</h2>
        <ol className="mx-auto mt-6 max-w-2xl space-y-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4 rounded-2xl border border-border bg-card p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                {i + 1}
              </span>
              <div>
                <p className="font-bold text-foreground">{s.title}</p>
                <p className="text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto mt-14 max-w-2xl rounded-2xl border border-border bg-muted/40 p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="text-sm leading-relaxed text-muted-foreground">
            <p className="font-bold text-foreground">Good to know</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Your lecture text is sent to the AI provider whose key you choose, so it is processed under their terms.</li>
              <li>Always check the cards. AI can make mistakes, especially with drug doses and clinical details.</li>
              <li>The app is free and its source code is public on GitHub. It is made for study use and is not medical advice.</li>
              <li>Windows may show a warning for a new, unsigned app. Choose More info, then Run anyway, if you downloaded it from this page.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-14 max-w-2xl">
        <h2 className="text-center font-serif text-3xl font-bold text-foreground">Questions students ask</h2>
        <div className="mt-6 space-y-3">
          {ANKI_FAQ.map((f) => (
            <details key={f.q} className="rounded-2xl border border-border bg-card p-4">
              <summary className="cursor-pointer font-bold text-foreground">{f.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
        <p className="mt-4 text-center text-sm text-muted-foreground">New to Anki? Read <Link to="/anki-for-medical-students" className="font-semibold text-primary hover:underline">Anki for medical students</Link>.</p>
      </section>

      <section className="mt-14 text-center">
        <h2 className="font-serif text-2xl font-bold text-foreground">Prefer a zip?</h2>
        <p className="mt-2 text-muted-foreground">
          <a className="font-semibold text-primary underline-offset-4 hover:underline" href={ZIP_URL} rel="noopener">
            Download the full app (about 140 MB)
          </a>
          , unzip it anywhere, and run AnkiCardMaker.exe.
        </p>
        <p className="mt-8 text-muted-foreground">
          Want more ways to study?{" "}
          <Link to="/" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
            <BookOpen className="h-4 w-4" /> Explore OmpathStudy <ArrowRight className="h-4 w-4" />
          </Link>
        </p>
      </section>
    </div>
  );
}
