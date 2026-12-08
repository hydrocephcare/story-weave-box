import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowLeft } from "lucide-react";
import RecentlyPublished from "@/components/RecentlyPublished";
import { useScopedYear } from "@/hooks/useMyYear";

export default function RecentlyAdded() {
  const [params] = useSearchParams();
  const { year: scopedYear } = useScopedYear();
  const requested = params.get("year");
  const year = requested === "all" ? undefined : Number(requested) || scopedYear || undefined;
  return <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-10">
    <Helmet>
      <title>{year ? `Year ${year} latest resources` : "Latest medical study resources"} | OmpathStudy</title>
      <meta name="description" content="Browse the newest published medical notes, MCQ banks, CATs, timed exams, past papers, essays, SAQ practice, flashcards, OSCEs and clinical cases across all academic years." />
      <link rel="canonical" href="https://www.ompathstudy.com/recent" />
    </Helmet>
    <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-primary"><ArrowLeft className="h-3.5 w-3.5" /> Home</Link>
    <div className="mb-6 mt-4">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">OmpathStudy · Resource library</p>
      <h1 className="mt-1 font-serif text-3xl font-bold text-foreground sm:text-4xl">Latest updates</h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">Find newly published resources across the site. Filter by academic year, unit and resource type to see what is relevant to your current teaching.</p>
      <div className="mt-4 flex flex-wrap gap-2" aria-label="Academic year">
        <Link to="/recent?year=all" aria-current={!year ? "page" : undefined} className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${!year ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:border-primary"}`}>All years</Link>
        {[1,2,3,4,5,6].map((y) => <Link key={y} to={`/recent?year=${y}`} aria-current={year === y ? "page" : undefined} className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${year === y ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:border-primary"}`}>Year {y}</Link>)}
      </div>
    </div>
    <RecentlyPublished year={year} limit={90} showAll className="!px-0" />
  </main>;
}
