import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowLeft } from "lucide-react";
import RecentlyPublished from "@/components/RecentlyPublished";
import { useScopedYear } from "@/hooks/useMyYear";

/** A full-page view of the same cross-site publication feed used on the homepages. */
export default function RecentlyAdded() {
  const { year: scopedYear } = useScopedYear();
  const [params] = useSearchParams();
  const rawYear = params.get("year");
  const requestedYear = rawYear && rawYear !== "all" ? Number(rawYear) : null;
  const year = rawYear === "all" ? null : requestedYear && requestedYear >= 1 && requestedYear <= 6 ? requestedYear : scopedYear;

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
      <Helmet>
        <title>{year ? "Latest Year " + year + " resources" : "Latest published resources"} | OmpathStudy</title>
        <meta name="description" content="Browse the newest study notes, MCQ banks, past papers, flashcards, clinical cases, OSCE resources and topic guides published on OmpathStudy." />
      </Helmet>
      <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="h-3.5 w-3.5" /> Home</Link>
      <div className="mt-4 mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">OmpathStudy library</p>
        <h1 className="mt-1 font-serif text-3xl font-bold text-foreground sm:text-4xl">{year ? "Latest in Year " + year : "Latest published resources"}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">A live stream of newly published learning resources across the site, with the newest additions first.</p>
        {year && <Link to="/recent?year=all" className="mt-3 inline-block text-xs font-bold text-primary hover:underline">Show all years instead</Link>}
        {!year && <div className="mt-3 flex flex-wrap gap-2">{[1,2,3,4,5,6].map((y) => <Link key={y} to={"/recent?year=" + y} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:border-primary hover:text-primary">Year {y}</Link>)}</div>}
      </div>
      <RecentlyPublished year={year ?? undefined} limit={60} className="!px-0" />
    </main>
  );
}
