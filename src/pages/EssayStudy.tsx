import EssayAnswer from "@/components/EssayAnswer";
import { useState, useEffect } from "react";
import { useParams, Link, useLocation, useNavigate } from "react-router-dom";
import { Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import PageBand from "@/components/PageBand";
import { supabase } from "@/integrations/supabase/client";
import { siteRows } from "@/lib/site-data";
import { getArticleById, getCategoryDisplayName, buildBlogPath } from "@/lib/store";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import PaperBody from "@/components/PaperBody";

interface Essay {
  id: string;
  slug: string;
  title: string;
  category: string;
  short_answer_questions: { question: string; answer: string; model_answer?: string; marks?: number | null }[];
  long_answer_questions: { question: string; answer: string; model_answer?: string; marks?: number | null }[];
  article_id: string | null;
}

type WrittenQuestion = { question: string; answer: string; marks?: number | null };

function WrittenPracticeSection({
  id,
  title,
  questions,
  storageKey,
}: {
  id: string;
  title: string;
  questions: WrittenQuestion[];
  storageKey: string;
}) {
  const [current, setCurrent] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [attempted, setAttempted] = useState<number[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      if (Array.isArray(saved.attempted)) {
        setAttempted(saved.attempted.filter((value: unknown) => Number.isInteger(value) && Number(value) >= 0 && Number(value) < questions.length));
      }
      if (Number.isInteger(saved.current)) {
        setCurrent(Math.max(0, Math.min(Number(saved.current), Math.max(0, questions.length - 1))));
      }
    } catch {
      // Progress storage is optional; practice remains usable when storage is unavailable.
    }
    setHydrated(true);
  }, [storageKey, questions.length]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ current, attempted, updatedAt: new Date().toISOString() }));
    } catch {
      // Private browsing or storage restrictions must not block practice.
    }
  }, [hydrated, storageKey, current, attempted]);

  if (!questions.length) return null;
  const question = questions[current];
  const isAttempted = attempted.includes(current);
  const goTo = (index: number) => {
    setCurrent(Math.max(0, Math.min(index, questions.length - 1)));
    setRevealed(false);
  };

  const last = current === questions.length - 1;
  return (
    <section className="mb-12 grid gap-x-12 gap-y-6 last:mb-0 lg:grid-cols-[minmax(0,1fr)_16rem]" aria-labelledby={`written-${id}`}>
      <div className="min-w-0">
        <h2 id={`written-${id}`} className="font-serif text-2xl font-bold">{title}</h2>
        <div className="mt-4 border-t border-border pt-5">
          <p className="text-sm font-semibold text-primary">Question {current + 1} of {questions.length}{Number(question.marks) > 0 ? `, ${question.marks} marks` : ""}</p>
          <div className="mt-2 text-lg font-semibold leading-relaxed"><PaperBody text={question.question} onClick={() => {}} /></div>
          {revealed && (
            <div className="mt-5 border-l-4 border-primary bg-primary/5 py-4 pl-5 pr-4">
              <p className="mb-2 font-bold text-primary">Model answer</p>
              {question.answer?.trim() ? (/!\[|<(?:img|table)|^\s*\|/m.test(question.answer) ? <PaperBody text={question.answer} onClick={() => {}} /> : <EssayAnswer text={question.answer} />) : <p className="text-muted-foreground">No model answer has been written for this question yet.</p>}
            </div>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => { setRevealed((v) => !v); if (!revealed && !isAttempted) setAttempted((p) => [...p, current]); }} className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">{revealed ? "Hide the answer" : "Show the answer"}</button>
            {questions.length > 1 && <>
              <button type="button" disabled={current === 0} onClick={() => goTo(current - 1)} className="inline-flex items-center gap-1 rounded-xl border border-border px-4 py-2.5 font-semibold hover:border-primary disabled:opacity-40"><ChevronLeft className="h-4 w-4" aria-hidden /> Back</button>
              <button type="button" disabled={last} onClick={() => goTo(current + 1)} className="inline-flex items-center gap-1 rounded-xl border border-border px-4 py-2.5 font-semibold hover:border-primary disabled:opacity-40">Next <ChevronRight className="h-4 w-4" aria-hidden /></button>
            </>}
          </div>
        </div>
      </div>
      <aside aria-label={`${title} progress`}>
        <div className="flex items-baseline justify-between"><p className="font-semibold">Progress</p><p className="text-sm tabular-nums text-muted-foreground">{attempted.length} of {questions.length}</p></div>
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
          {questions.map((_, i) => <button key={i} type="button" onClick={() => goTo(i)} aria-label={`Question ${i + 1}${attempted.includes(i) ? ", answered" : ""}`} aria-current={current === i ? "step" : undefined} className={`h-9 w-9 rounded-lg text-sm font-semibold tabular-nums ${current === i ? "bg-primary text-primary-foreground" : attempted.includes(i) ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted"}`}>{i + 1}</button>)}
        </div>
        {attempted.length > 0 && <button type="button" onClick={() => { setAttempted([]); goTo(0); }} className="mt-3 text-sm font-semibold text-muted-foreground hover:text-primary">Start over</button>}
      </aside>
    </section>
  );
}

export default function EssayStudy() {
  const { slug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [essay, setEssay] = useState<Essay | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [linkedArticlePath, setLinkedArticlePath] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setLoadFailed(false);

    const slugify = (value: string) => String(value || "").toLowerCase().trim()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
    const cleanPublicSlug = (rawSlug: string | null | undefined, title: string) => {
      const base = String(rawSlug || slugify(title) || "essay").trim().toLowerCase();
      return base
        .replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, "")
        .replace(/-[0-9a-f]{6,12}$/i, "")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "") || "essay";
    };

    const lookup = async (): Promise<Essay[]> => {
      // Our own SQL endpoint first (the Data API is the part that keeps answering 504); the Data API is the fallback.
      const wantedSlug = slug.toLowerCase();
      const cand = await siteRows<any>("essays", "id,slug,title", "created_at", 3000);
      if (cand) {
        const hit = cand.filter((row) => cleanPublicSlug(row.slug, row.title) === wantedSlug || slugify(row.title || "") === wantedSlug || String(row.slug || "").toLowerCase() === wantedSlug || wantedSlug.includes(String(row.id)));
        // the saved list can be older than a new essay, so an empty match goes on to ask the database itself
        const full = await Promise.all(hit.map((row) => siteRows<any>("essays", "id,slug,title,category,short_answer_questions,long_answer_questions,article_id", "created_at", 1, { id: row.id })));
        if (hit.length && full.every((r) => r !== null)) return full.flatMap((r) => r as Essay[]);
      }
      const uuid = slug.match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i)?.[0];
      if (uuid) {
        const byId = await supabase.from("essays").select("*").eq("id", uuid).eq("published", true).is("deleted_at", null).maybeSingle();
        if (byId.data) return [byId.data as unknown as Essay];
      }

      // Match the same cleaned slug rules used by the server and sitemap.
      // Load all matching records so repeated titles from different units do
      // not randomly select one row or generate a different canonical URL.
      const { data: candidates, error } = await supabase.from("essays")
        .select("id,slug,title")
        .eq("published", true)
        .is("deleted_at", null)
        .order("created_at", { ascending: true })
        .limit(1500);
      if (error) throw error;
      const wanted = slug.toLowerCase();
      const matches = (candidates || []).filter((row: any) =>
        cleanPublicSlug(row.slug, row.title) === wanted ||
        slugify(row.title || "") === wanted ||
        String(row.slug || "").toLowerCase() === wanted
      );
      if (!matches.length) return [];
      const { data: fullRows, error: fullError } = await supabase.from("essays")
        .select("*")
        .in("id", matches.map((row: any) => row.id))
        .eq("published", true)
        .is("deleted_at", null)
        .order("created_at", { ascending: true });
      if (fullError) throw fullError;
      return (fullRows || []) as unknown as Essay[];
    };

    const mergeQuestions = (rows: Essay[], field: "short_answer_questions" | "long_answer_questions") => {
      const seen = new Set<string>();
      const merged: { question: string; answer: string }[] = [];
      for (const row of rows) {
        for (const item of Array.isArray(row[field]) ? row[field] : []) {
          const question = String(item?.question || "").replace(/\s+/g, " ").trim();
          if (!question) continue;
          // older sets keep the answer under "model_answer"
          if (item && !item.answer && item.model_answer) item.answer = item.model_answer;
          const answer = String(item?.answer || "").replace(/\s+/g, " ").trim();
          const key = `${question.toLowerCase()}|${answer.toLowerCase()}`;
          if (seen.has(key)) continue;
          seen.add(key);
          merged.push(item);
        }
      }
      return merged;
    };

    lookup()
      .then((rows) => {
        if (!rows.length) {
          setEssay(null);
          setLoading(false);
          return;
        }
        const categories = [...new Set(rows.map((row) => String(row.category || "").trim()).filter(Boolean))];
        const e = {
          ...rows[0],
          category: categories.join(" · "),
          short_answer_questions: mergeQuestions(rows, "short_answer_questions"),
          long_answer_questions: mergeQuestions(rows, "long_answer_questions"),
        } as Essay;
        setEssay(e);
        const canonicalSlug = cleanPublicSlug(e.slug, e.title);
        const canonicalPath = `/essays/${canonicalSlug}`;
        if (location.pathname !== canonicalPath) navigate(canonicalPath, { replace: true });
        updateMetaTags({
          title: `${e.title} – Essay`,
          description: `Practice ${e.short_answer_questions.length + e.long_answer_questions.length} structured medical questions on ${e.title} here.`,
          url: `${SITE_URL}${canonicalPath}`,
          type: "article",
        });
        setLoading(false);
      })
      .catch(() => {
        setEssay(null);
        setLoadFailed(true);
        setLoading(false);
      });
  }, [slug, location.pathname, navigate, retryKey]);

  useEffect(() => {
    let mounted = true;

    if (!essay?.article_id) {
      setLinkedArticlePath(null);
      return () => {
        mounted = false;
      };
    }

    getArticleById(essay.article_id)
      .then((article) => {
        if (!mounted) return;
        setLinkedArticlePath(article ? buildBlogPath(article) : `/blog/${essay.article_id}`);
      })
      .catch(() => {
        if (!mounted) return;
        setLinkedArticlePath(`/blog/${essay.article_id}`);
      });

    return () => {
      mounted = false;
    };
  }, [essay?.article_id]);

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  if (!essay) {
    return (
      <main className="pb-16">
        <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "Written questions" }]} title={loadFailed ? "This page did not load" : "We could not find those questions"} lead={loadFailed ? "The connection dropped. The questions are still there." : "They may have been removed, or the address may be wrong."} />
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-5 py-6 sm:py-8">
          {loadFailed && <button type="button" onClick={() => setRetryKey((k) => k + 1)} className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Try again</button>}
          <Link to="/papers" className="font-semibold text-primary underline-offset-4 hover:underline">Past papers</Link>
          <Link to="/mcqs" className="font-semibold text-primary underline-offset-4 hover:underline">MCQ banks</Link>
        </div>
      </main>
    );
  }

  const shorts = essay.short_answer_questions, longs = essay.long_answer_questions;
  const title = essay.title.replace(/\s*(?:·|:|—|–|-)\s*(?:practice questions\s*(?:—|–|-)\s*)?(?:written|essay) questions$/i, "");
  const unit = essay.category && essay.category !== "Uncategorized" ? getCategoryDisplayName(essay.category) : "";
  const count = [shorts.length && `${shorts.length} short-answer question${shorts.length === 1 ? "" : "s"}`, longs.length && `${longs.length} essay${longs.length === 1 ? "" : "s"}`].filter(Boolean).join(" and ");
  return (
    <main className="pb-16">
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "MCQs", to: "/mcqs" }, { label: unit || "Written questions" }]}
        title={title} lead={`${count}. Write your answer first, then compare it with the model answer.`}
        aside={linkedArticlePath ? <Link to={linkedArticlePath} className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:border-white hover:bg-white/10">Read the notes</Link> : undefined}
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        <WrittenPracticeSection id="short" title="Short answers" questions={shorts} storageKey={`ompath-essay-practice:${essay.id}:section-b`} />
        <WrittenPracticeSection id="long" title="Essays" questions={longs} storageKey={`ompath-essay-practice:${essay.id}:section-c`} />
      </div>
    </main>
  );
}
