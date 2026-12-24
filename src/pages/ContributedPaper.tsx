import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Sparkles } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";

type Mcq = { n: number | null; q: string; options: string[]; correct: number; explanation: string; repaired?: boolean };
type Written = { n: number | null; q: string; marks: number | null; explanation: string; repaired?: boolean };
type Paper = {
  slug: string; title: string; unit: string; year: number | null; university: string | null; assessment: string; exam_year: string; kind: string; question_count: number;
  content: string; page_count?: number; mcq_path?: string | null; tidy?: { mcqs: Mcq[]; written: Written[]; repaired: number } | null;
};

export default function ContributedPaper() {
  const { slug = "" } = useParams();
  const [paper, setPaper] = useState<Paper | null>(null);
  const [state, setState] = useState<"loading" | "missing" | "error" | "ok">("loading");
  const [tidying, setTidying] = useState(false);
  const [tidyError, setTidyError] = useState("");
  const autoTried = useRef(false);
  const [tab, setTab] = useState<"original" | "practice" | null>(null);

  const load = () => fetch(`/api/contribute?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
    .then(async (r) => (r.status === 404 ? "missing" : r.ok ? ((await r.json()) as { paper: Paper }) : "error"));

  useEffect(() => {
    let live = true;
    setState("loading");
    load()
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    // the person who added the paper never has to ask: the clean version is built quietly while they look at the original
    if (state === "ok" && paper && !paper.tidy && uploadedAs && !autoTried.current) { autoTried.current = true; void tidy(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, paper]);

  const tidy = async () => {
    setTidying(true); setTidyError("");
    try {
      const r = await fetch("/api/contribute", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "tidy", slug }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Could not tidy this paper just now.");
      const fresh = await load();
      if (typeof fresh !== "string") setPaper(fresh.paper);
    } catch (e) { setTidyError(e instanceof Error ? e.message : "Could not tidy this paper just now."); }
    setTidying(false);
  };

  const t = paper?.tidy;
  const uploadedAs = (() => { try { return localStorage.getItem("ompath_upload_name_" + slug) || ""; } catch { return ""; } })();
  const pages = paper?.page_count || 0;
  const view = tab || (pages ? "original" : "practice");
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-24 pt-8 sm:px-6">
      <Link to="/exam-revision" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary"><ArrowLeft className="h-4 w-4" aria-hidden /> All papers by CAT</Link>
      {state === "loading" && <div className="mt-6 h-64 animate-pulse rounded-2xl bg-muted/40" aria-busy="true" />}
      {state === "missing" && <p className="mt-8 text-foreground">We could not find that paper. It may have been removed.</p>}
      {state === "error" && <p role="alert" className="mt-8 text-foreground">The paper could not be loaded just now. Please try again in a moment.</p>}
      {state === "ok" && paper && (
        <article className="mt-4">
          <p className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {paper.university && <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-primary">{paper.university.match(/\(([^)]+)\)/)?.[1] || paper.university}</span>}
            <span>{paper.assessment}</span>{paper.exam_year && <span>{paper.exam_year}</span>}{paper.year && <span>Year {paper.year}</span>}<span>{paper.unit}</span>
          </p>
          <h1 className="mt-2 font-serif text-3xl font-bold leading-tight text-foreground">{paper.title}</h1>
          {uploadedAs && <p className="mt-1 text-xs text-muted-foreground">Your file: {uploadedAs}</p>}
          <p className="mt-1 text-sm text-muted-foreground">
            {t ? `${t.mcqs.length} MCQs${t.written.length ? ` and ${t.written.length} written questions` : ""}, tidied from a student's upload.` : `${paper.question_count} questions, shared by a student.`}
          </p>

          {pages > 0 && (
            <div role="tablist" className="mt-5 inline-flex rounded-full border border-border bg-card p-1 text-sm font-semibold">
              {([["original", "Original paper"], ["practice", "Practice version"]] as const).map(([id, label]) => (
                <button key={id} role="tab" aria-selected={view === id} onClick={() => setTab(id)} className={`rounded-full px-4 py-1.5 transition ${view === id ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{label}</button>
              ))}
            </div>
          )}

          {view === "original" && pages > 0 && (
            <div className="mt-5 space-y-4">
              {Array.from({ length: pages }, (_, i) => (
                <img key={i} src={`/api/contribute?page=${encodeURIComponent(paper.slug)}&n=${i + 1}`} alt={`${paper.title}, page ${i + 1} of ${pages}`} loading={i < 2 ? "eager" : "lazy"} className="w-full rounded-xl border border-border bg-white shadow-sm" />
              ))}
            </div>
          )}

          {view === "practice" && paper.mcq_path && (
            <Link to={paper.mcq_path} className="mt-5 flex items-center justify-between rounded-2xl bg-primary px-5 py-4 text-primary-foreground transition hover:opacity-95">
              <span><span className="block text-xs font-bold uppercase tracking-wider opacity-80">Interactive</span><span className="block font-serif text-lg font-bold">Practise these as an MCQ set</span></span>
              <span aria-hidden className="text-xl">→</span>
            </Link>
          )}

          {view === "practice" && !t && (
            <div className="mt-6 rounded-2xl border border-border bg-card p-5">
              <p className="font-semibold text-foreground">This paper is still in its raw form.</p>
              <p className="mt-1 text-sm text-muted-foreground">We can clean up the questions, fix reading errors, add the missing options and give answers with explanations.</p>
              <button type="button" onClick={tidy} disabled={tidying} className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60">
                {tidying ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />} {tidying ? "Tidying… this takes about a minute" : "Tidy this paper"}
              </button>
              {tidyError && <p role="alert" className="mt-2 text-sm text-destructive">{tidyError}</p>}
            </div>
          )}

          {view === "practice" && t && t.mcqs.length > 0 && (
            <section className="mt-8" aria-label="Multiple choice questions">
              <h2 className="font-serif text-xl font-bold text-foreground">Multiple choice</h2>
              <ol className="mt-4 space-y-4">
                {t.mcqs.map((q, i) => (
                  <li key={i} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                    <p className="font-semibold leading-relaxed text-foreground"><span className="mr-2 text-primary">{q.n || i + 1}.</span>{q.q}</p>
                    <ul className="mt-3 space-y-1.5 text-[15px]">
                      {q.options.map((o, k) => <li key={k} className="flex gap-2 text-foreground/90"><span className="w-5 shrink-0 font-bold text-muted-foreground">{String.fromCharCode(65 + k)}</span><span>{o}</span></li>)}
                    </ul>
                    <details className="mt-3 text-sm">
                      <summary className="cursor-pointer font-semibold text-primary">Show answer</summary>
                      <p className="mt-2 text-foreground"><strong>{String.fromCharCode(65 + q.correct)}.</strong> {q.options[q.correct]}</p>
                      {q.explanation && <p className="mt-1 text-muted-foreground">{q.explanation}</p>}
                    </details>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {view === "practice" && t && t.written.length > 0 && (
            <section className="mt-10" aria-label="Written questions">
              <h2 className="font-serif text-xl font-bold text-foreground">Written questions</h2>
              <ol className="mt-4 space-y-4">
                {t.written.map((q, i) => (
                  <li key={i} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                    <p className="font-semibold leading-relaxed text-foreground"><span className="mr-2 text-primary">{q.n || i + 1}.</span>{q.q}{q.marks ? <span className="ml-2 text-xs font-bold text-muted-foreground">({q.marks} marks)</span> : null}</p>
                    {q.explanation && <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold text-primary">Model answer outline</summary><p className="mt-2 whitespace-pre-line text-muted-foreground">{q.explanation}</p></details>}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {view === "practice" && t && <p className="mt-6 text-xs text-muted-foreground">Questions were cleaned up automatically. Where a question or option could not be read, an examiner-style one was written for the same topic{t.repaired ? ` (${t.repaired} here)` : ""}. Answers are AI suggestions, so check them against your notes.</p>}

          {view === "practice" && <details className="mt-8 rounded-2xl border border-border p-4 text-sm">
            <summary className="cursor-pointer font-semibold text-muted-foreground">Original text as read from the file</summary>
            <div className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap text-xs leading-6 text-muted-foreground">{paper.content}</div>
          </details>}
        </article>
      )}
    </main>
  );
}
