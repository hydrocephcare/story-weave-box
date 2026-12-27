import PageBand from "@/components/PageBand";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { updateMetaTags } from "@/lib/seo";

const REPO = "https://github.com/hydrocephcare/anki-card-maker";

const H2 = "mt-10 font-serif text-2xl font-bold text-foreground";
const P = "mt-4 leading-relaxed text-foreground/90";
const LI = "leading-relaxed text-foreground/90";

export default function AnkiCardMakerBlog() {
  useEffect(() => {
    updateMetaTags({
      title: "OmpathStudy Anki Card Maker: creating cards from lecture materials",
      description:
        "Learn how OmpathStudy Anki Card Maker helps prepare Anki flashcards from lecture files, how to set it up, and how to review AI-generated cards safely.",
      url: "https://www.ompathstudy.com/anki-card-maker/blog",
      type: "article",
    });
  }, []);

  return (
    <div className="pb-16">
      <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "Anki Card Maker", to: "/anki-card-maker" }, { label: "Why I built it" }]} title="Create Anki cards from lecture materials with OmpathStudy"
        lead="A free Windows companion app for preparing Anki flashcards from lecture materials." links={[{ to: "/flashcards", label: "Flashcards" }, { to: "/anki-for-medical-students", label: "Anki guide" }, { to: "/anki-card-maker", label: "Anki Card Maker" }, { to: "/anki-card-maker/blog", label: "Why I built it" }]} here="/anki-card-maker/blog" />
    <article className="mx-auto max-w-6xl px-5 py-6 sm:py-8 [&>*]:max-w-3xl [&>p:first-child]:mt-0">

      <p className={P}>
        If you study medicine, you know the problem. You sit through a lecture, you get a 90-slide PowerPoint, and you promise yourself
        you will make flashcards tonight.
      </p>
      <p className={P}>OmpathStudy Anki Card Maker is designed to reduce the manual work involved in preparing cards from lecture materials.</p>
      <p className={P}>
        I am a Year 4 medical student, and I hit that wall again and again. Anki works. Spaced repetition works. The part that does not
        scale is <strong>making the cards</strong>. So I built <strong>Anki Card Maker</strong>.
      </p>

      <h2 className={H2}>What it does</h2>
      <p className={P}>You give it your lecture file: a PDF, a PowerPoint or a Word document. It reads the content and builds cards straight into your own Anki.</p>
      <ul className="mt-4 list-disc space-y-2 pl-6">
        <li className={LI}><strong>Concept cards</strong> that ask a proper question and give a structured answer, the way a good worksheet would.</li>
        <li className={LI}><strong>Cloze cards</strong> for the facts you simply need to know cold.</li>
        <li className={LI}><strong>The source slide</strong> on the back of each card, so you can go back to where it came from.</li>
        <li className={LI}><strong>Whole folders at once.</strong> Point it at a week of lectures and let it run.</li>
        <li className={LI}><strong>Your deck, your tags.</strong> Cards land in the deck you choose.</li>
      </ul>

      <h2 className={H2}>What you need</h2>
      <ul className="mt-4 list-disc space-y-2 pl-6">
        <li className={LI}>Windows 10 or 11</li>
        <li className={LI}>The free <strong>Anki</strong> app, with the <strong>AnkiConnect</strong> add-on (code 2055492159)</li>
        <li className={LI}>A free AI key. The app has links to get one from Groq or Gemini, and a button to test it</li>
      </ul>
      <p className={P}>Nothing to subscribe to, and your keys stay on your own computer.</p>

      <h2 className={H2}>How to set it up</h2>
      <ol className="mt-4 list-decimal space-y-2 pl-6">
        <li className={LI}>Install Anki and add AnkiConnect, then restart Anki.</li>
        <li className={LI}>Download the installer and run it.</li>
        <li className={LI}>Open the AI and keys page and paste in a free key.</li>
        <li className={LI}>Drop in a lecture and press Generate.</li>
      </ol>
      <p className={P}>Your cards show up in Anki a few minutes later.</p>

      <h2 className={H2}>Be careful with AI cards</h2>
      <p className={P}>
        I want to be straight with you. AI makes mistakes. It can get a drug dose wrong or mix up two similar conditions. So treat the
        cards as a first draft:
      </p>
      <ul className="mt-4 list-disc space-y-2 pl-6">
        <li className={LI}>Skim every deck before you start studying it.</li>
        <li className={LI}>Check anything with a number in it: doses, cut-offs, ranges.</li>
        <li className={LI}>Fix or delete a card the moment it looks wrong.</li>
      </ul>
      <p className={P}>
        The tool saves you the typing. It does not replace your judgement, and in medicine your judgement is the whole point. Also, your
        lecture text is sent to the AI provider whose key you use, so it is handled under their terms. Do not feed it anything that
        identifies a patient.
      </p>

      <h2 className={H2}>The aim: less manual preparation</h2>
      <p className={P}>
        I use AI every day, and I think a lot about what it does to how we learn. The part I am happy to hand over is the typing. The
        part I am not handing over is the understanding. A tool like this is only worth it if the time you save goes into actually
        learning the material.
      </p>

      <div className="mt-10 rounded-2xl border border-border bg-card p-6 text-center">
        <h2 className="font-serif text-2xl font-bold text-foreground">Get it</h2>
        <p className="mt-2 text-muted-foreground">Free for Windows. The source code is public on GitHub.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link to="/anki-card-maker"><Download className="mr-2 h-5 w-5" /> Download Anki Card Maker</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href={REPO} target="_blank" rel="noopener noreferrer">View source</a>
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Windows may warn you the first time you run it, because it is a new app from an independent developer. Choose More info, then Run anyway.
        </p>
      </div>

      <p className="mt-8 text-sm text-muted-foreground">
        If something breaks or you want a feature, tell me. I am making this for students, so your feedback shapes what comes next.
        Anki Card Maker is a study aid. It is not medical advice.
      </p>
    </article>
    </div>
  );
}
