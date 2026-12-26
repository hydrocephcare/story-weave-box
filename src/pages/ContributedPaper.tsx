import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, FolderOpen, Landmark, Loader2, Sparkles } from "lucide-react";
import { updateMetaTags } from "@/lib/seo";

type Mcq = { n: number | null; q: string; options: string[]; correct: number; explanation: string; repaired?: boolean };
type Written = { n: number | null; q: string; marks: number | null; explanation: string; repaired?: boolean };
type Paper = {
  slug: string; title: string; unit: string; year: number | null; university: string | null; assessment: string; exam_year: string; kind: string; question_count: number;
  content: string; page_count?: number; mcq_path?: string | null; tidy?: { mcqs: Mcq[]; written: Written[]; repaired: number; essayPath?: string | null } | null;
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
    if (state === "ok" && paper && !paper.tidy && !autoTried.current) { autoTried.current = true; void tidy(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, paper]);

  useEffect(() => {
    if (state !== "ok" || !paper || paper.tidy) return;
    const timer = window.setInterval(async () => {
      const fresh = await load().catch(() => "error" as const);
      if (typeof fresh !== "string" && fresh.paper.tidy) setPaper(fresh.paper);
    }, 8000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, paper?.tidy]);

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
  const pages = 0; // full-page scans are no longer kept; only figure pictures are
  const view = tab || (pages ? "original" : "practice");
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-24 pt-8 sm:px-6">
      <Link to="/exam-revision" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary"><ArrowLeft className="h-4 w-4" aria-hidden /> All papers by CAT</Link>
      {state === "loading" && <div className="mt-6 h-64 animate-pulse rounded-2xl bg-muted/40" aria-busy="true" />}
      {state === "missing" && <p className="mt-8 text-foreground">We could not find that paper. It may have been removed.</p>}
      {state === "error" && <p role="alert" className="mt-8 text-foreground">The paper could not be loaded just now. Please try again in a moment.</p>}
      {state === "ok" && paper && (
        <article className="mt-4">
          <h1 className="text-2xl font-bold leading-tight text-foreground sm:text-3xl">{paper.title}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><FolderOpen className="h-4 w-4 text-foreground" aria-hidden /> Course: <span className="font-medium text-primary">{paper.unit}</span></span>
            {paper.university && <span className="inline-flex items-center gap-1.5"><Landmark className="h-4 w-4 text-foreground" aria-hidden /> University: <span className="font-medium text-primary">{paper.university.replace(/\s*\([^)]*\)/, "")}</span></span>}
            {paper.year && <span>Year {paper.year}</span>}
            <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-foreground" aria-hidden /> {paper.exam_year || new Date().getFullYear()}</span>
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">{paper.assessment}</span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {paper.mcq_path ? <Link to={paper.mcq_path} className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"><Sparkles className="h-4 w-4" aria-hidden /> Practise MCQs</Link> : <span className="inline-flex items-center gap-2 rounded-full bg-muted px-6 py-2.5 text-sm font-semibold text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Preparing practice</span>}
            {t?.essayPath && <Link to={t.essayPath} className="inline-flex items-center rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-foreground hover:border-primary">Written questions</Link>}
          </div>
          <p className="mt-4 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            {t ? `This paper has ${t.mcqs.length} multiple-choice questions${t.written.length ? ` and ${t.written.length} written questions` : ""} with answers and explanations, tidied automatically from a student's upload.` : `${paper.question_count} questions, shared by a student. The practice version is being prepared.`}
            {uploadedAs && <span className="block text-xs">Your file: {uploadedAs}</span>}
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

          {view === "practice" && (
            <div className="mt-5 space-y-3">
              {paper.mcq_path && (
                <Link to={paper.mcq_path} className="flex items-center justify-between rounded-2xl bg-primary px-5 py-4 text-primary-foreground transition hover:opacity-95">
                  <span><span className="block text-xs font-bold uppercase tracking-wider opacity-80">MCQ practice</span><span className="block font-serif text-lg font-bold">{t?.mcqs.length || ""} questions with answers and explanations</span></span>
                  <span aria-hidden className="text-xl">→</span>
                </Link>
              )}
              {t?.essayPath && (
                <Link to={t.essayPath} className="flex items-center justify-between rounded-2xl border border-border bg-card px-5 py-4 transition hover:border-primary/50">
                  <span><span className="block text-xs font-bold uppercase tracking-wider text-muted-foreground">Written questions</span><span className="block font-serif text-lg font-bold text-foreground">{t.written.length} essay and short-answer questions</span></span>
                  <span aria-hidden className="text-xl text-primary">→</span>
                </Link>
              )}
              {t && <p className="text-xs text-muted-foreground">Cleaned up automatically from the original. Where a question or option could not be read, an examiner-style one was written for the same topic{t.repaired ? ` (${t.repaired} here)` : ""}. Answers are suggestions, so check them against your notes.</p>}
            </div>
          )}

          {view === "practice" && !t && (
            <div className="mt-6 rounded-2xl border border-border bg-card p-5">
              <p className="font-semibold text-foreground">The practice version is being prepared.</p>
              <p className="mt-1 text-sm text-muted-foreground">We are cleaning up the questions, fixing reading errors and writing answers with explanations. This takes about a minute.</p>
              <button type="button" onClick={tidy} disabled={tidying} className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60">
                {tidying ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />} {tidying ? "Preparing…" : "Prepare it now"}
              </button>
              {tidyError && <p role="alert" className="mt-2 text-sm text-destructive">{tidyError}</p>}
            </div>
          )}

          {view === "practice" && <details className="mt-8 rounded-2xl border border-border p-4 text-sm">
            <summary className="cursor-pointer font-semibold text-muted-foreground">Original text as read from the file</summary>
            <div className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap text-xs leading-6 text-muted-foreground">{paper.content}</div>
          </details>}
        </article>
      )}
    </main>
  );
}
