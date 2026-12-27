import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import PageBand from "@/components/PageBand";
import { canonicalUnit, tidyTitle } from "@/lib/examMeta";
import { updateMetaTags } from "@/lib/seo";

type Mcq = { n: number | null; q: string; options: string[]; correct: number; explanation: string; repaired?: boolean };
type Written = { n: number | null; q: string; marks: number | null; explanation: string; repaired?: boolean };
type Paper = {
  slug: string; title: string; unit: string; year: number | null; university: string | null; assessment: string; exam_year: string; kind: string; question_count: number;
  content: string; page_count?: number; pages?: { n: number; src: string }[]; created_at?: string; mcq_path?: string | null; tidy?: { mcqs: Mcq[]; written: Written[]; repaired: number; essayPath?: string | null } | null;
};

export default function ContributedPaper() {
  const { slug = "" } = useParams();
  const [paper, setPaper] = useState<Paper | null>(null);
  const [state, setState] = useState<"loading" | "missing" | "error" | "ok">("loading");
  const [tidying, setTidying] = useState(false);
  const [tidyError, setTidyError] = useState("");
  const autoTried = useRef(false);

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
          title: `${tidyTitle(result.paper.title)}: ${result.paper.unit} ${result.paper.assessment} questions`,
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
    if (state !== "ok" || !paper || (paper.tidy && !arriving(paper))) return;
    const timer = window.setInterval(async () => {
      const fresh = await load().catch(() => "error" as const);
      if (typeof fresh !== "string" && (fresh.paper.tidy || (fresh.paper.pages?.length ?? 0) !== (paper.pages?.length ?? 0))) setPaper(fresh.paper);
    }, 8000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, paper?.tidy, paper?.pages?.length]);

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
  const band = "inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold";
  if (state !== "ok" || !paper) return (
    <main className="pb-16">
      <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "Past papers", to: "/papers" }, { label: "Shared paper" }]}
        title={state === "loading" ? "Opening the paper" : state === "missing" ? "We could not find that paper" : "The paper could not be loaded"}
        lead={state === "loading" ? undefined : state === "missing" ? "It may have been removed, or the address may be wrong." : "Please try again in a moment."} />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        {state === "loading" ? <div className="h-40 animate-pulse rounded-2xl bg-muted/40" aria-busy="true" />
          : <Link to="/exam-revision" className="inline-flex rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">See all papers by CAT</Link>}
      </div>
    </main>
  );
  const unit = canonicalUnit(paper.unit);
  const more = `/exam-revision?${paper.year ? `year=${paper.year}&` : ""}unit=${encodeURIComponent(unit)}&sem=all`;
  const facts = [["Unit", unit], ["Year", paper.year ? `Year ${paper.year}` : ""], ["Exam", paper.assessment], ["Sat in", paper.exam_year], ["University", (paper.university || "").replace(/\s*\([^)]*\)/, "")]].filter(([, v]) => v);
  return (
    <main className="pb-16">
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Past papers", to: "/papers" }, { label: unit, to: more }]}
        title={tidyTitle(paper.title)}
        lead={t ? `${t.mcqs.length} multiple-choice questions${t.written.length ? ` and ${t.written.length} written questions` : ""}, each with an answer and an explanation.` : `${paper.question_count} questions, shared by a student.`}
        aside={<div className="flex flex-wrap gap-2">
          {paper.mcq_path && <Link to={paper.mcq_path} className={`${band} bg-[hsl(var(--highlight))] text-[hsl(var(--ink))] hover:opacity-90`}>Practise MCQs</Link>}
          {t?.essayPath && <Link to={t.essayPath} className={`${band} border border-white/30 hover:border-white hover:bg-white/10`}>Written questions</Link>}
        </div>}
      />
      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-5 py-6 sm:py-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <article className="min-w-0">
          <PaperPages paper={paper} />
          {!t && (
            <section aria-live="polite" className="mb-8">
              <h2 className="font-serif text-2xl font-bold">The practice version is being prepared</h2>
              <p className="mt-1 text-muted-foreground">We are cleaning up the questions, fixing reading errors and writing the answers. It takes about a minute, and this page updates by itself.</p>
              <button type="button" onClick={tidy} disabled={tidying} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90 disabled:opacity-60">
                {tidying && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {tidying ? "Preparing…" : "Prepare it now"}
              </button>
              {tidyError && <p role="alert" className="mt-2 text-sm text-destructive">{tidyError}</p>}
            </section>
          )}
          {!!t?.mcqs.length && <QuestionList title="Questions in this paper" items={t.mcqs.map((m) => m.q)} to={paper.mcq_path} />}
          {!!t?.written.length && <QuestionList title="Written questions" items={t.written.map((w) => w.q)} to={t.essayPath} />}
          {t && <p className="text-sm text-muted-foreground">Tidied automatically from a student's upload. {t.repaired ? `${t.repaired} question${t.repaired === 1 ? "" : "s"} could not be read fully and ${t.repaired === 1 ? "was" : "were"} rewritten on the same topic. ` : ""}Answers are suggestions, so check them against your notes.</p>}
          {(!t || !paper.pages?.length) && paper.content && <details className="border-y border-border py-3.5">
            <summary className="cursor-pointer font-semibold">Text as read from the file</summary>
            <div className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{paper.content}</div>
          </details>}
        </article>
        <aside>
          <h2 className="font-serif text-2xl font-bold">About this paper</h2>
          <dl className="mt-3 border-t border-border">
            {facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-border py-2.5 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}
          </dl>
          {uploadedAs && <p className="mt-3 break-words text-sm text-muted-foreground">Your file: {uploadedAs}</p>}
          <Link to={more} className="mt-4 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline">More {unit} papers</Link>
          <br /><Link to="/contribute" className="mt-2 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline">Add your own paper</Link>
        </aside>
      </div>
    </main>
  );
}

/** Pages of a paper added in the last few minutes may still be on their way. */
const arriving = (p: Paper) => !!p.created_at && Date.now() - Date.parse(p.created_at) < 10 * 60_000 && (p.pages?.length ?? 0) < Math.min(60, p.page_count || 1);

/** The paper as it was uploaded, page by page. A tap opens a page full screen (ImageLightbox). */
function PaperPages({ paper }: { paper: Paper }) {
  const [all, setAll] = useState(false);
  const pages = paper.pages ?? [];
  const total = Math.max(paper.page_count || 0, pages.length);
  if (!pages.length) return arriving(paper) ? <p className="mb-8 flex items-center gap-2 text-muted-foreground" aria-live="polite"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> The pages of this paper are being saved.</p>
    : <p className="mb-8 text-muted-foreground">Pictures of this paper's pages were not kept. If you have the file, <Link to="/contribute" className="font-semibold text-primary underline-offset-4 hover:underline">add it again</Link> and its pages will show here.</p>;
  const shown = all ? pages : pages.slice(0, 3);
  return (
    <section className="mb-10">
      <h2 className="font-serif text-2xl font-bold">The paper <span className="font-normal text-muted-foreground">{total === 1 ? "1 page" : pages.length < total ? `${pages.length} of ${total} pages` : `${total} pages`}</span></h2>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">As it was uploaded. Tap a page to enlarge it.</p>
      <div className="space-y-5">
        {shown.map(({ n, src }, i) => (
          <figure key={n} className="m-0">
            <img src={src} alt={`Page ${n} of ${tidyTitle(paper.title)}`} loading={i ? "lazy" : "eager"} decoding="async" onLoad={(e) => { e.currentTarget.style.aspectRatio = "auto"; }} style={{ aspectRatio: "1 / 1.45" }} className="w-full cursor-zoom-in rounded-lg border border-border bg-white" />
            <figcaption className="mt-1.5 text-center text-sm text-muted-foreground">Page {n}{total > 1 ? ` of ${total}` : ""}</figcaption>
          </figure>
        ))}
      </div>
      {pages.length > 3 && <button type="button" onClick={() => setAll(!all)} className="mt-5 w-full rounded-xl border border-border px-5 py-3 font-bold hover:border-primary/60">{all ? "Show fewer pages" : `Show all ${pages.length} pages`}</button>}
    </section>
  );
}

/** The question stems, so the page shows what the paper asks before the student starts. */
function QuestionList({ title, items, to }: { title: string; items: string[]; to?: string | null }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 8);
  return (
    <section className="mb-10">
      <h2 className="mb-3 font-serif text-2xl font-bold">{title} <span className="font-normal text-muted-foreground">{items.length}</span></h2>
      <ol className="border-t border-border">
        {shown.map((q, i) => <li key={i} className="flex gap-3 border-b border-border py-3 text-[15px] leading-relaxed"><span className="w-7 shrink-0 font-semibold tabular-nums text-primary">{i + 1}</span><span className="min-w-0 break-words">{q}</span></li>)}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        {to && <Link to={to} className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Answer them</Link>}
        {items.length > 8 && <button type="button" onClick={() => setAll(!all)} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">{all ? "Show fewer" : `Show all ${items.length}`}</button>}
      </div>
    </section>
  );
}
