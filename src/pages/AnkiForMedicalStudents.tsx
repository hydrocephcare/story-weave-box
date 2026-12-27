import PageBand from "@/components/PageBand";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { updateMetaTags } from "@/lib/seo";

export const ANKI_FAQ = [
  { q: "What is Anki?", a: "Anki is a free flashcard program that shows each card again just before you would forget it. This is called spaced repetition. It runs on Windows, Mac, Linux, Android and iPhone." },
  { q: "Why do medical students use Anki?", a: "Medicine has a huge amount of facts to remember for a long time. Anki makes you recall each fact from memory (active recall) at growing intervals (spacing), which is the opposite of re-reading notes." },
  { q: "How do I make Anki cards from a PDF or lecture slides?", a: "You can type cards by hand, or use a card maker that reads the file for you. Anki Card Maker is a free Windows app that reads PDFs, PowerPoints and Word files and builds the cards straight into your Anki deck." },
  { q: "Is there a free AI Anki card generator?", a: "Yes. Anki Card Maker is free. You bring your own free AI key (for example from Groq or Google Gemini), so there is no subscription." },
  { q: "Are AI-made Anki cards accurate?", a: "They are a first draft. Always check the cards against your lecture notes and textbook, especially drug doses and clinical details, before you rely on them." },
  { q: "What makes a good Anki card?", a: "One idea per card, a clear question, a short answer, and cloze deletions for facts you must know cold. Add a tag for the unit and the lecture so you can study by topic before a CAT." },
];

const H2 = "mt-10 font-serif text-2xl font-bold text-foreground";
const P = "mt-4 leading-relaxed text-foreground/90";
const LI = "leading-relaxed text-foreground/90";

export default function AnkiForMedicalStudents() {
  useEffect(() => {
    updateMetaTags({
      title: "Anki for medical students: how to make flashcards from lectures fast",
      description: "What Anki is, why spaced repetition works for medicine, how to write good cards, and a free tool that turns PDFs and slides into Anki cards automatically.",
      url: "https://www.ompathstudy.com/anki-for-medical-students",
      type: "article",
      keywords: ["Anki for medical students", "make Anki cards from PDF", "Anki card generator", "AI flashcard maker free", "spaced repetition medicine", "Anki cards from lecture slides", "Anki MBChB", "Anki Kenya medical students"],
      jsonLd: [
        { "@context": "https://schema.org", "@type": "Article", headline: "Anki for medical students: how to make flashcards from lectures fast", author: { "@type": "Organization", name: "OmpathStudy" }, mainEntityOfPage: "https://www.ompathstudy.com/anki-for-medical-students" },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: ANKI_FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      ],
    });
  }, []);

  return (
    <div className="pb-16">
      <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "Flashcards", to: "/flashcards" }, { label: "Anki guide" }]} title="Anki for medical students: make flashcards from your lectures, fast"
        lead="Reading your notes again feels productive, but it is one of the weakest ways to learn. Anki fixes that. This guide explains what Anki is, how to write cards that work, and how to stop losing your evenings to card making." links={[{ to: "/flashcards", label: "Flashcards" }, { to: "/anki-for-medical-students", label: "Anki guide" }, { to: "/anki-card-maker", label: "Anki Card Maker" }, { to: "/anki-card-maker/blog", label: "Why I built it" }]} here="/anki-for-medical-students" />
    <article className="mx-auto max-w-6xl px-5 py-6 sm:py-8 [&>*]:max-w-3xl [&>h2:first-child]:mt-0">

      <h2 className={H2}>What Anki is, in one minute</h2>
      <p className={P}>Anki is a free flashcard app. You see the question, try to recall the answer from memory, then check. You tell Anki how easy it was, and it decides when to show the card again: soon if it was hard, much later if it was easy. That schedule is called <strong>spaced repetition</strong>, and trying to remember before you look is called <strong>active recall</strong>. Together they are the two best-supported study methods there are.</p>

      <h2 className={H2}>Why it suits medicine</h2>
      <ul className="mt-4 list-disc space-y-2 pl-6">
        <li className={LI}>You must remember thousands of facts for years, not just until the CAT.</li>
        <li className={LI}>Short daily reviews fit between ward rounds and lectures.</li>
        <li className={LI}>It shows you honestly what you do not know, before the examiner does.</li>
      </ul>

      <h2 className={H2}>How to write a good card</h2>
      <ul className="mt-4 list-disc space-y-2 pl-6">
        <li className={LI}><strong>One idea per card.</strong> A card that asks for ten things will be failed ten ways.</li>
        <li className={LI}><strong>Ask a real question.</strong> “What are the causes of bowel obstruction?” beats “Bowel obstruction”.</li>
        <li className={LI}><strong>Use cloze cards for facts</strong> you must know cold, such as cut-offs and drug names.</li>
        <li className={LI}><strong>Tag by unit and lecture</strong>, so before a CAT you can study only Surgery or only Paediatrics.</li>
      </ul>

      <h2 className={H2}>The real problem is making the cards</h2>
      <p className={P}>A single lecture can have 90 slides. Turning them into good cards by hand takes hours, and most students give up by week three. This is where a card maker helps.</p>

      <h2 className={H2}>Turn PDFs and slides into Anki cards automatically</h2>
      <p className={P}><strong>Anki Card Maker</strong> is a free Windows app built by a Year 4 medical student. Give it a PDF, PowerPoint or Word file, or a whole folder, and it builds concept cards and cloze cards straight into your own Anki, tagged and with the source slide. You use your own free AI key, so there is no subscription.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button asChild><Link to="/anki-card-maker"><Download className="mr-2 h-4 w-4" /> Get Anki Card Maker</Link></Button>
        <Button asChild variant="outline"><Link to="/anki-card-maker/blog">Why I built it</Link></Button>
      </div>

      <h2 className={H2}>Frequently asked questions</h2>
      <div className="mt-4 space-y-5">
        {ANKI_FAQ.map((f) => (
          <div key={f.q}>
            <h3 className="font-bold text-foreground">{f.q}</h3>
            <p className="mt-1 leading-relaxed text-foreground/90">{f.a}</p>
          </div>
        ))}
      </div>

      <div className="mt-12 rounded-2xl border border-border bg-muted/40 p-6">
        <p className="font-bold text-foreground">Studying for a CAT?</p>
        <p className="mt-1 text-sm text-muted-foreground">Cards build memory. Past papers build exam technique. Use both.</p>
        <Link to="/exam-revision" className="mt-3 inline-flex items-center gap-1 font-bold text-primary hover:underline">Revise by CAT <ArrowRight className="h-4 w-4" /></Link>
      </div>
      <p className="mt-6 text-xs text-muted-foreground">For study use only. AI-made cards can contain mistakes; check them against your lecture notes and textbooks. Not medical advice.</p>
    </article>
    </div>
  );
}
