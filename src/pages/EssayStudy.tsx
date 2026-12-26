import { useState, useEffect } from "react";
import { useParams, Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, FileText, BookOpen, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  short_answer_questions: { question: string; answer: string; marks?: number | null }[];
  long_answer_questions: { question: string; answer: string; marks?: number | null }[];
  article_id: string | null;
}

type WrittenQuestion = { question: string; answer: string; marks?: number | null };

function WrittenPracticeSection({
  section,
  title,
  questions,
  storageKey,
  accent = "primary",
}: {
  section: "B" | "C";
  title: string;
  questions: WrittenQuestion[];
  storageKey: string;
  accent?: "primary" | "accent";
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
  const progress = Math.round((attempted.length / questions.length) * 100);
  const goTo = (index: number) => {
    setCurrent(Math.max(0, Math.min(index, questions.length - 1)));
    setRevealed(false);
  };

  return (
    <section className="mb-9" aria-labelledby={`written-section-${section}`}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={`written-section-${section}`} className="flex items-center gap-2 font-serif text-lg font-bold text-foreground">
            <FileText className={`h-5 w-5 ${accent === "accent" ? "text-accent" : "text-primary"}`} />
            Section {section} · {title} ({questions.length})
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">Attempt each question first, then reveal the model answer and mark your progress</p>
        </div>
        <span className="text-xs font-semibold tabular-nums text-muted-foreground">{attempted.length}/{questions.length} attempted</span>
      </div>

      <div className="mb-4 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`Section ${section} progress`} aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={attempted.length}>
        <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${progress}%` }} />
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">Question {current + 1} of {questions.length}</span>
          {Number.isFinite(Number(question.marks)) && Number(question.marks) > 0 && (
            <span className="text-xs font-semibold text-muted-foreground">{question.marks} marks</span>
          )}
        </div>

        <div className="mt-4 text-base font-semibold leading-relaxed text-foreground">
          <PaperBody text={question.question} onClick={() => {}} />
        </div>

        {revealed && (
          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-primary">Model answer</p>
            {question.answer?.trim()
              ? <PaperBody text={question.answer} onClick={() => {}} />
              : <p className="text-sm text-muted-foreground">No model answer has been supplied for this question yet.</p>}
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setRevealed((value) => !value)}>
            {revealed ? "Hide model answer" : "Reveal model answer"}
          </Button>
          <Button variant={isAttempted ? "secondary" : "outline"} onClick={() => setAttempted((previous) => isAttempted ? previous.filter((item) => item !== current) : [...previous, current])}>
            {isAttempted ? "Undo attempt" : "Mark attempted"}
          </Button>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <Button variant="outline" size="sm" disabled={current === 0} onClick={() => goTo(current - 1)}>
          <ChevronLeft className="mr-1 h-4 w-4" /> Previous
        </Button>
        <span className="text-xs text-muted-foreground">Progress is saved on this device</span>
        <Button variant="outline" size="sm" disabled={current === questions.length - 1} onClick={() => goTo(current + 1)}>
          Next <ChevronRight className="ml-1 h-4 w-4" />
        </Button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2" aria-label={`Jump to a Section ${section} question`}>
        {questions.map((_, index) => (
          <button
            key={index}
            type="button"
            onClick={() => goTo(index)}
            aria-label={`Go to question ${index + 1}`}
            aria-current={current === index ? "step" : undefined}
            className={`flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors ${current === index ? "border-primary bg-primary text-primary-foreground" : attempted.includes(index) ? "border-primary/30 bg-primary/5 text-primary" : "border-border bg-background text-muted-foreground hover:border-primary/40"}`}
          >
            {index + 1}
            {attempted.includes(index) && <CheckCircle2 className="h-3 w-3" />}
          </button>
        ))}
      </div>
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
        if (!hit.length) return [];
        const full = await Promise.all(hit.map((row) => siteRows<any>("essays", "id,slug,title,category,short_answer_questions,long_answer_questions,article_id", "created_at", 1, { id: row.id })));
        if (full.every((r) => r !== null)) return full.flatMap((r) => r as Essay[]);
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
      <div className="mx-auto max-w-3xl px-6 py-20 text-center">
        <h1 className="mb-4 font-serif text-3xl font-bold text-foreground">{loadFailed ? "This page could not load" : "Essay not found"}</h1>
        {loadFailed && <p className="mb-4 text-muted-foreground">The connection dropped. Your essay is still there.</p>}
        <div className="flex justify-center gap-3">
          {loadFailed && <Button onClick={() => setRetryKey((k) => k + 1)}>Try again</Button>}
          <Button asChild variant="outline"><Link to="/mcqs"><ArrowLeft className="mr-2 h-4 w-4" /> Back to MCQs</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pb-20 pt-8 sm:px-6 sm:py-12">
      <Button asChild variant="ghost" size="sm" className="-ml-1 mb-4 gap-2 text-muted-foreground">
        <Link to="/mcqs"><ArrowLeft className="h-4 w-4" /> Back to MCQs</Link>
      </Button>

      <div className="mb-6">
        <h1 className="mb-2 font-serif text-2xl font-bold text-foreground sm:text-3xl">{essay.title}</h1>
        {essay.category !== "Uncategorized" && (
          <span className="inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            {getCategoryDisplayName(essay.category)}
          </span>
        )}
        {essay.article_id && (
          <Link to={linkedArticlePath || `/blog/${essay.article_id}`} className="ml-2 inline-flex items-center gap-1 text-xs text-primary hover:underline">
            <BookOpen className="h-3 w-3" /> View Article
          </Link>
        )}
      </div>

      <WrittenPracticeSection
        section="B"
        title="Short Answer Questions"
        questions={essay.short_answer_questions}
        storageKey={`ompath-essay-practice:${essay.id}:section-b`}
      />

      <WrittenPracticeSection
        section="C"
        title="Long Answer Questions"
        questions={essay.long_answer_questions}
        storageKey={`ompath-essay-practice:${essay.id}:section-c`}
        accent="accent"
      />
    </div>
  );
}
