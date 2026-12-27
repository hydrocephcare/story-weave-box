import PageBand from "@/components/PageBand";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, Brain, Download, FileText, FolderOpen, KeyRound, Layers, RefreshCw } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";
import { ANKI_FAQ } from "@/lib/ankiFaq";

const REPO = "https://github.com/hydrocephcare/anki-card-maker";
const INSTALLER_URL = `${REPO}/releases/download/v1.0.0/AnkiCardMaker-Setup.exe`;
const ZIP_URL = `${REPO}/releases/latest/download/AnkiCardMaker-app.zip`;

const FEATURES = [
  { icon: FileText, title: "Any lecture file", text: "Drop in PDFs, PowerPoints and Word documents. It reads the text and the slides." },
  { icon: Brain, title: "Worksheet-style cards", text: "Concept cards with structured questions, plus cloze cards for the key facts." },
  { icon: Layers, title: "Straight into Anki", text: "Cards are created in your own Anki, in the deck you choose, with tags and the source slide." },
  { icon: FolderOpen, title: "Whole folders", text: "Point it at a folder of lectures and let it work through them in one batch." },
  { icon: KeyRound, title: "Your own AI keys", text: "Use free keys from Groq, Gemini and others. No subscription to us, and your keys stay on your PC." },
  { icon: RefreshCw, title: "In-app updates", text: "Check for and install available app updates from the Updates tab." },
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
      title: "Anki Card Maker | Create flashcards from lecture materials",
      description:
        "Create Anki flashcards from PDF, PowerPoint and Word lecture materials. Generate question-and-answer and cloze cards, then add them to your selected Anki deck.",
      url: "https://www.ompathstudy.com/anki-card-maker",
      keywords: ["Anki card maker", "make Anki cards from PDF", "Anki flashcard generator", "AI Anki cards free", "PDF to Anki", "PowerPoint to Anki", "Anki for medical students"],
      jsonLd: [
        { "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Anki Card Maker", applicationCategory: "EducationalApplication", operatingSystem: "Windows 10, Windows 11", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, description: "A free Windows app that turns PDFs, slides and notes into Anki flashcards." },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: ANKI_FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      ],
    });
  }, []);

  return (
    <main className="pb-16">
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Flashcards", to: "/flashcards" }, { label: "Anki Card Maker" }]}
        title="Turn your lectures into Anki cards"
        lead="Create Anki flashcards from your lecture materials with OmpathStudy. Anki Card Maker turns PDFs, PowerPoint presentations and Word documents into editable cards and adds them to the Anki deck you select."
        aside={<div className="flex flex-wrap gap-2">
          <a href={INSTALLER_URL} rel="noopener" className="inline-flex items-center gap-2 rounded-full bg-[hsl(var(--highlight))] px-5 py-2.5 text-sm font-bold text-[hsl(var(--ink))] hover:opacity-90"><Download className="h-4 w-4" aria-hidden /> Download for Windows</a>
          <a href={REPO} target="_blank" rel="noopener noreferrer" className="rounded-full border border-white/30 px-4 py-2.5 text-sm font-semibold hover:border-white hover:bg-white/10">Source code</a>
        </div>}
        links={[{ to: "/flashcards", label: "Flashcards" }, { to: "/anki-for-medical-students", label: "Anki guide" }, { to: "/anki-card-maker", label: "Anki Card Maker" }, { to: "/anki-card-maker/blog", label: "Why I built it" }]} here="/anki-card-maker"
      />
      <div className="mx-auto max-w-6xl space-y-12 px-5 py-6 sm:py-8">
      <section>
        <p className="text-sm text-muted-foreground">Windows 10 or 11. Needs the free Anki app. The installer is about 12 MB, and the app downloads when you run it.</p>
        <ul className="mt-5 grid border-t border-border sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3 border-b border-border py-4"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden /><span><span className="block font-semibold">{title}</span><span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">{text}</span></span></li>
          ))}
        </ul>
      </section>

      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-2">
        <section>
          <h2 className="font-serif text-2xl font-bold">Set up in four steps</h2>
          <ol className="mt-3 border-t border-border">
            {STEPS.map((s, i) => <li key={s.title} className="flex gap-3 border-b border-border py-3.5"><span className="w-5 shrink-0 font-serif text-xl font-bold leading-6 text-primary">{i + 1}</span><span><span className="block font-semibold">{s.title}</span><span className="block text-sm leading-relaxed text-muted-foreground">{s.text}</span></span></li>)}
          </ol>
        </section>
        <section>
          <h2 className="font-serif text-2xl font-bold">Good to know</h2>
          <ul className="mt-3 border-t border-border">
            {["Your lecture text is sent to the AI provider whose key you choose, so it is processed under their terms.", "Always check the cards. AI can make mistakes, especially with drug doses and clinical details.", "The app is free and its source code is public on GitHub. It is made for study use and is not medical advice.", "Windows may show a warning for a new, unsigned app. Choose More info, then Run anyway, if you downloaded it from this page."].map((x) => <li key={x} className="border-b border-border py-3.5 leading-relaxed">{x}</li>)}
          </ul>
        </section>
      </div>

      <section>
        <h2 className="font-serif text-2xl font-bold">Questions students ask</h2>
        <div className="mt-3 border-t border-border">
          {ANKI_FAQ.map((f) => <details key={f.q} className="border-b border-border py-3.5"><summary className="cursor-pointer font-semibold">{f.q}</summary><p className="mt-2 max-w-3xl leading-relaxed text-muted-foreground">{f.a}</p></details>)}
        </div>
      </section>

      <section>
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
    </main>
  );
}
