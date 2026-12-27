import { Link, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import PageBand from "@/components/PageBand";
import { Helmet } from "react-helmet-async";

const GO = [["/blog", "Study notes", "Every unit, year by year"], ["/mcqs", "MCQ banks", "The explanation opens under each answer"], ["/papers", "Past papers and CATs", "Real papers with their answers"], ["/topics", "Topics A to Z", "One page for each disease, drug or structure"]];

export default function NotFound() {
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const ogUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${location.pathname}${location.search}`
      : location.pathname;
  const title = "Page Not Found | OmpathStudy Kenya";
  const description =
    "We couldn’t find that page on OmpathStudy. Browse notes, flashcards, MCQs, exams and stories for Kenyan medical and health students.";
  const keywords =
    "OmpathStudy, 404, page not found, medical education Kenya, study notes, flashcards, MCQs, exams";

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="keywords" content={keywords} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={ogUrl} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <PageBand title="We could not find that page" lead="It may have been renamed, merged into a fuller page or taken down. Search for the subject instead." />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) navigate(`/topics?q=${encodeURIComponent(q.trim())}`); }} className="flex max-w-2xl gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search a topic" placeholder="Search a topic, for example asthma" className="h-12 min-w-0 flex-1 rounded-xl border border-input bg-background px-4 text-[15px]" />
          <button type="submit" className="rounded-xl bg-primary px-5 font-bold text-primary-foreground hover:opacity-90">Search</button>
        </form>
        <ul className="mt-8 grid gap-x-10 border-t border-border sm:grid-cols-2">
          {GO.map(([to, name, text]) => <li key={to} className="border-b border-border"><Link to={to} className="group block py-3.5"><span className="block font-bold group-hover:text-primary group-hover:underline">{name}</span><span className="block text-sm text-muted-foreground">{text}</span></Link></li>)}
        </ul>
      </div>
    </div>
  );
}
