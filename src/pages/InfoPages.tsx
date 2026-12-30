import { shareCard } from "@/lib/seo";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import PageBand from "@/components/PageBand";
import { ArrowRight, Mail, MessageCircle, ShieldCheck } from "lucide-react";

const SITE = "https://www.ompathstudy.com";
const EMAIL = "ompathstudy@gmail.com";
const WHATSAPP = "254115475543";

/** The menu shared by the pages about the site itself. */
const INFO_PAGES = [{ to: "/about-us", label: "About" }, { to: "/contact", label: "Contact" }, { to: "/partners", label: "Partners" }, { to: "/privacy", label: "Privacy and terms" }, { to: "/download-app", label: "Get the app" }];
const START = [{ to: "/blog", label: "Study notes" }, { to: "/papers", label: "Past papers" }, { to: "/mcqs", label: "MCQs" }, { to: "/topics", label: "Topics A to Z" }, { to: "/contribute", label: "Add your papers" }];

function Shell({ title, description, path, crumb, heading, lead, children }: { title: string; description: string; path: string; crumb: string; heading: string; lead: string; children: React.ReactNode }) {
  return (
    <main className="pb-20">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={`${SITE}${path}`} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={`${SITE}${path}`} />
        <meta property="og:image" content={shareCard(heading)} />
      </Helmet>
      <PageBand crumbs={[{ label: "Home", to: "/" }, { label: crumb }]} title={heading} lead={lead} links={INFO_PAGES} here={path} />
      <div className="mx-auto grid max-w-6xl gap-x-14 gap-y-12 px-5 py-6 sm:py-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 max-w-3xl text-[17px] leading-[1.75] text-foreground/85">{children}</div>
        <aside>
          <h2 className="font-serif text-2xl font-bold">Start studying</h2>
          <ul className="mt-3 border-t border-border">
            {START.map((l) => <li key={l.to} className="border-b border-border"><Link to={l.to} className="group flex items-center justify-between gap-3 py-3 text-[15px] font-semibold hover:text-primary">{l.label}<ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary" aria-hidden /></Link></li>)}
          </ul>
        </aside>
      </div>
    </main>
  );
}
const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="mt-10 font-serif text-2xl font-bold text-foreground first:mt-0">{children}</h2>;
const Dots = ({ items }: { items: string[] }) => (
  <ul className="mt-4 space-y-3">{items.map((t) => <li key={t} className="flex gap-3"><span className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />{t}</li>)}</ul>
);

export function AboutUs() {
  return (
    <Shell title="About Ompath Study | Free medical notes, past papers and MCQs" description="Ompath Study is a free place to study medicine: notes, past papers, MCQs, flashcards and a page on every topic, organised by year and unit." path="/about-us" crumb="About Ompath Study" heading="One place for your medical notes" lead="Notes, past papers, questions and a page on every topic, sorted by year and unit, so you spend your time studying and not searching.">
      <H2>What it is</H2>
      <p className="mt-2.5">Ompath Study is a free study site for medical students. It started as a student's own collection of notes and grew from there. Everything is organised the way a course is: by year, by unit, by topic.</p>

      <H2>Why it exists</H2>
      <p className="mt-2.5">In medical school the notes are everywhere: some in lecture slides, some in a chat group, some in a photo of a past paper on a friend's phone. Before an exam I spent more time finding things than reading them. So I put them in one place, sorted by year and unit, with the questions next to the notes and the answers explained.</p>

      <H2>What you can do here</H2>
      <Dots items={[
        "Read study notes for each year and unit, and answer the practice questions at the end.",
        "Look up any disease, structure or process on its own topic page.",
        "Attempt past papers and question banks, with the answers explained.",
        "Make flashcards from any page and review them each day.",
        "Ask Ompath AI when something does not make sense.",
      ]} />

      <H2>What is on the site today</H2>
      <p className="mt-2.5">More than a thousand study notes, real CATs and past papers, question banks, flashcards and a page on every topic, across Years 1 to 6. New things appear under <Link to="/recent" className="font-semibold text-primary hover:underline">Recently added</Link>.</p>

      <H2>How the pages are made</H2>
      <p className="mt-2.5">Notes come from lectures, standard textbooks and past papers, rewritten into short, clear pages with questions after them. Topic pages draw on the same notes. Every picture is credited to its author. Pages are checked and corrected as readers and lecturers send in mistakes.</p>

      <H2>Please remember</H2>
      <p className="mt-2.5">This is a study aid, not medical advice. It does not replace your lecturers, your textbooks or a doctor. If you think you or someone else may be unwell, see a doctor or go to the nearest hospital.</p>

      <div className="mt-12 flex flex-wrap gap-3">
        <Link to="/topics" className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground">Browse topics <ArrowRight className="h-4 w-4" aria-hidden /></Link>
        <Link to="/contact" className="inline-flex items-center rounded-xl border border-border px-5 py-2.5 font-bold hover:border-primary/60">Contact</Link>
      </div>
    </Shell>
  );
}

export function Contact() {
  const row = "group flex items-start gap-4 border-b border-border py-4 first:border-t";
  const ico = "mt-1 h-5 w-5 shrink-0 text-primary";
  return (
    <Shell title="Contact Ompath Study" description="Send feedback, report a mistake, or share notes with Ompath Study." path="/contact" crumb="Contact" heading="Write to us" lead="Found a mistake, want to share notes, or have an idea? Send it. Corrections are fixed quickly.">
      <a href={`mailto:${EMAIL}`} className={row}><Mail className={ico} aria-hidden /><span><span className="block text-lg font-bold group-hover:text-primary">Email</span><span className="block text-foreground/75">{EMAIL}</span><span className="block text-sm text-muted-foreground">Feedback, corrections and notes to share.</span></span></a>
      <a href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noopener noreferrer" className={row}><MessageCircle className={ico} aria-hidden /><span><span className="block text-lg font-bold group-hover:text-primary">WhatsApp</span><span className="block text-foreground/75">Message me directly</span><span className="block text-sm text-muted-foreground">Quick questions and help with your account.</span></span></a>
      <a href={`mailto:${EMAIL}?subject=${encodeURIComponent("Correction")}`} className={row}><ShieldCheck className={ico} aria-hidden /><span><span className="block text-lg font-bold group-hover:text-primary">Report a mistake</span><span className="block text-foreground/75">Tell me the page and what is wrong</span><span className="block text-sm text-muted-foreground">Every page also has a "Report an issue" button.</span></span></a>

      <H2>Sending notes</H2>
      <p className="mt-2.5">Lecture notes, slides and past papers help everyone. Email or WhatsApp them with the unit, the year and the lecturer, and say whether you would like a credit. Only share material you are allowed to share.</p>
      <p className="mt-6"><Link to="/partners" className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline">Universities, societies and publishers <ArrowRight className="h-4 w-4" aria-hidden /></Link></p>
    </Shell>
  );
}

export function Privacy() {
  return (
    <Shell title="Privacy, terms and medical disclaimer | Ompath Study" description="How Ompath Study handles your data, the terms of use and the medical disclaimer." path="/privacy" crumb="Privacy and terms" heading="Privacy, terms and disclaimer" lead="Plain words about your data, how to use the site, and what it is not.">
      <H2>Medical disclaimer</H2>
      <p className="mt-2.5">Everything on Ompath Study is for education. It is not medical advice, a diagnosis or a treatment plan, and it does not replace a doctor, a lecturer's teaching or your hospital's guidelines. Drug names and treatment outlines are given for learning, never as a prescription, and doses are left out on purpose. If you think you or someone you know may have a medical condition, see a doctor or health worker. In an emergency, go to the nearest hospital.</p>
      <H2>What I collect</H2>
      <p className="mt-2.5">If you create an account I keep your email address and the profile details you choose to provide, such as your name, university and year of study. Account features may save your own study progress, bookmarks, flashcards and quiz results so that they are available to you. Personal records such as your MCQ answers and mistakes are protected by account-level database rules and are not shown in admin analytics. You can read public notes and articles without signing in; an account is required for search and interactive study tools such as MCQs, flashcards, exams, revision tools and your dashboard.</p>
      <H2>How site analytics protects your privacy</H2>
      <p className="mt-2.5">Ompath Study uses privacy-preserving, aggregate analytics to understand overall platform performance. It counts total page views, visits, returning visits, broad device categories and the number of sign-ins. It also counts how often search, course, resource, MCQ, flashcard and exam features are used. It counts how often each page is opened each day, and how often a word or short phrase is searched for on this site, so that the topics people look for can be written. These are daily totals with no name, account or browser identifier beside them. It does not keep a person-by-person list of pages, searches or study history. The visitor and usage analytics dashboards show totals only, never individual student activity.</p>
      <p className="mt-2.5">For visitor and returning-visit totals, the system uses a random browser identifier for guests and a pseudonymous account identifier for signed-in sessions. These identifiers are used only to calculate unique and returning totals; they are not displayed as personal profiles and are not connected to page paths or search content. Broad device categories are counted in aggregate. The analytics system does not collect IP addresses, precise location, full browser fingerprints or MCQ question and answer text. Historical individual search records and page-level visit trails have been cleared.</p>
      <p className="mt-2.5">Ompath Study does not sell personal data. Analytics is used to improve the platform, not to monitor individual students.</p>
      <p className="mt-2.5">When you use Ompath AI, your question and matching passages from the site are sent to an AI service so it can answer, so please do not type personal details into a question.</p>
      <H2>Your choices</H2>
      <p className="mt-2.5">You can ask me to delete your account and data at any time by emailing <a className="font-semibold text-primary hover:underline" href={`mailto:${EMAIL}`}>{EMAIL}</a>. You can also clear the site's saved data from your browser settings.</p>
      <H2>Using the site</H2>
      <p className="mt-2.5">The material is free for personal study. Please do not copy and resell it, or upload anything you do not have the right to share. Notes and past papers are put together from teaching material and standard references. If you own something here and want it credited or removed, write to me and I will act promptly. Pictures are used under their free licences and credited to their authors. I try hard to be accurate, but mistakes happen: check important facts against your textbook and your lecturers, and tell me when you find one.</p>
      <H2>Contact</H2>
      <p className="mt-2.5">Questions about any of this: <a className="font-semibold text-primary hover:underline" href={`mailto:${EMAIL}`}>{EMAIL}</a>, or the <Link to="/contact" className="font-semibold text-primary hover:underline">contact page</Link>.</p>
    </Shell>
  );
}
