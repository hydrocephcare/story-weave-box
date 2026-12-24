import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";

type Paper = { slug: string; title: string; unit: string; year: number | null; university: string | null; assessment: string; exam_year: string; kind: string; question_count: number; content: string };

export default function ContributedPaper() {
  const { slug = "" } = useParams();
  const [paper, setPaper] = useState<Paper | null>(null);
  const [state, setState] = useState<"loading" | "missing" | "error" | "ok">("loading");
  useEffect(() => {
    let live = true;
    setState("loading");
    fetch(`/api/contribute?slug=${encodeURIComponent(slug)}`)
      .then(async (r) => (r.status === 404 ? "missing" : r.ok ? ((await r.json()) as { paper: Paper }) : "error"))
      .then((result) => {
        if (!live) return;
        if (typeof result === "string") { setState(result as "missing" | "error"); return; }
        setPaper(result.paper); setState("ok");
        updateMetaTags({
          title: `${result.paper.title}: ${result.paper.unit} ${result.paper.assessment} questions`,
          description: `${result.paper.assessment} paper for ${result.paper.unit}${result.paper.year ? `, Year ${result.paper.year}` : ""}${result.paper.exam_year ? ` (${result.paper.exam_year})` : ""}. ${result.paper.question_count} questions to revise from, free.`,
        });
      })
      .catch(() => live && setState("error"));
    return () => { live = false; };
  }, [slug]);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-24 pt-8 sm:px-6">
      <Link to="/exam-revision" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary"><ArrowLeft className="h-4 w-4" aria-hidden /> All papers by CAT</Link>
      {state === "loading" && <div className="mt-6 h-64 animate-pulse rounded-2xl bg-muted/40" aria-busy="true" />}
      {state === "missing" && <p className="mt-8 text-foreground">We could not find that paper. It may have been removed.</p>}
      {state === "error" && <p role="alert" className="mt-8 text-foreground">The paper could not be loaded just now. Please try again in a moment.</p>}
      {state === "ok" && paper && (
        <article className="mt-4">
          <p className="flex flex-wrap gap-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">Contributed past paper</span>
            <span>{paper.assessment}</span>{paper.exam_year && <span>{paper.exam_year}</span>}{paper.year && <span>Year {paper.year}</span>}<span>{paper.unit}</span>{paper.university && <span>{paper.university}</span>}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-bold leading-tight text-foreground">{paper.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{paper.question_count} questions · shared by a student. Check answers against your notes.</p>
          <div className="mt-6 whitespace-pre-wrap rounded-2xl border border-border bg-card p-5 text-[15px] leading-7 text-foreground">{paper.content}</div>
        </article>
      )}
    </main>
  );
}
