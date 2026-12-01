import { useState, useEffect } from "react";
import { useParams, Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, ChevronDown, ChevronUp, FileText, BookOpen, Lock, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getArticleById, getCategoryDisplayName, buildBlogPath } from "@/lib/store";
import { motion, AnimatePresence } from "framer-motion";
import { SITE_URL, updateMetaTags } from "@/lib/seo";
import SaqPractice from "@/components/SaqPractice";
import { useAccess } from "@/lib/access";
import { openSubscribePrompt } from "@/lib/subscribe-prompt";

interface Essay {
  id: string;
  slug: string;
  title: string;
  category: string;
  short_answer_questions: { question: string; answer: string }[];
  long_answer_questions: { question: string; answer: string }[];
  article_id: string | null;
}

export default function EssayStudy() {
  const { slug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [essay, setEssay] = useState<Essay | null>(null);
  const access = useAccess();
  const [loading, setLoading] = useState(true);
  const [openSaq, setOpenSaq] = useState<Set<number>>(new Set());
  const [openLaq, setOpenLaq] = useState<Set<number>>(new Set());
  const [linkedArticlePath, setLinkedArticlePath] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;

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
        setLoading(false);
      });
  }, [slug, location.pathname, navigate]);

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

  const toggleSaq = (i: number) => {
    setOpenSaq((prev) => {
      const n = new Set(prev);
      n.has(i) ? n.delete(i) : n.add(i);
      return n;
    });
  };

  const toggleLaq = (i: number) => {
    setOpenLaq((prev) => {
      const n = new Set(prev);
      n.has(i) ? n.delete(i) : n.add(i);
      return n;
    });
  };

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  if (!essay) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-20 text-center">
        <h1 className="mb-4 font-serif text-3xl font-bold text-foreground">Essay not found</h1>
        <Button asChild variant="outline"><Link to="/essays"><ArrowLeft className="mr-2 h-4 w-4" /> Back</Link></Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pb-20 pt-8 sm:px-6 sm:py-12">
      <Button asChild variant="ghost" size="sm" className="-ml-1 mb-4 gap-2 text-muted-foreground">
        <Link to="/essays"><ArrowLeft className="h-4 w-4" /> Back to Essays</Link>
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

      {essay.short_answer_questions.length > 0 && (
        <div className="mb-8">
          <h2 className="mb-3 flex items-center gap-2 font-serif text-lg font-bold text-foreground">
            <FileText className="h-5 w-5 text-primary" /> Short Answer Questions ({essay.short_answer_questions.length})
          </h2>
          <SaqPractice id={essay.id} questions={essay.short_answer_questions} />
        </div>
      )}

      {essay.long_answer_questions.length > 0 && (
        <div>
          <h2 className="mb-3 flex items-center gap-2 font-serif text-lg font-bold text-foreground">
            <FileText className="h-5 w-5 text-accent" /> Long Answer Questions ({essay.long_answer_questions.length})
          </h2>
          <div className="space-y-2">
            {essay.long_answer_questions.map((q, i) => {
              const open = access.canReveal && openLaq.has(i);
              return (
                <article key={i} className="rounded-xl border border-border bg-card p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{i + 1}</span>
                    <p className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-relaxed text-foreground">{q.question}</p>
                  </div>
                  <button type="button" onClick={() => access.canReveal ? toggleLaq(i) : openSubscribePrompt("Subscribe or restore your pass to reveal this model answer.")} aria-expanded={open} className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/5 px-3 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400">
                    {access.canReveal ? <Eye className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    {access.canReveal ? (open ? "Hide answer" : "Reveal answer") : "Reveal (subscribers)"}
                    {access.canReveal && (open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />)}
                  </button>
                  <AnimatePresence>
                    {open && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="note-body mt-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-[15px] leading-7 text-foreground">
                          <div className="whitespace-pre-wrap">{q.answer}</div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
