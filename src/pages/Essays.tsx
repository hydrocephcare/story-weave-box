import { useState, useEffect, useMemo } from "react";
import LoadMoreButton from "@/components/LoadMoreButton";
import { Link, useSearchParams } from "react-router-dom";
import { Loader2, FileText, ChevronRight, ChevronDown } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { getCategoryDisplayName, getYearFromCategory, buildEssayPath } from "@/lib/store";
import { updateMetaTags } from "@/lib/seo";

interface Essay {
  id: string;
  slug: string;
  title: string;
  category: string;
  created_at: string;
  article_id: string | null;
}

const INITIAL_VISIBLE = 20;
const LOAD_MORE_STEP = 20;

export default function Essays() {
  useEffect(() => {
    updateMetaTags({
      title: "Medical Essays",
      description: "Structured medical short answer questions (SAQs) and long answer questions (LAQs) for medical, nursing and other health students.",
    });
  }, []);
  const [essays, setEssays] = useState<Essay[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const [searchParams] = useSearchParams();
  const selectedYear = searchParams.get("year") || "All";

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    supabase
      .from("essays")
      .select("id,slug,title,category,created_at,article_id")
      .eq("published", true)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) throw error;
        if (active) setEssays((data || []) as unknown as Essay[]);
      })
      .catch(() => {
        if (active) { setEssays([]); setLoadError(true); }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retryKey]);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE);
  }, [selectedYear]);

  const filtered = useMemo(() => {
    if (selectedYear === "All") return essays;
    return essays.filter((e) => getYearFromCategory(e.category) === selectedYear);
  }, [essays, selectedYear]);
  const retryLoad = () => setRetryKey((value) => value + 1);

  return (
    <div className="min-h-screen bg-background">
      <section className="border-b border-border bg-gradient-to-br from-accent/5 via-background to-primary/5 px-4 py-10 sm:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-4 py-1.5 text-xs font-semibold text-accent-foreground">
              <FileText className="h-3.5 w-3.5" /> SAQs & LAQs
            </div>
            <h1 className="mb-3 font-serif text-3xl font-bold text-foreground sm:text-4xl">
              Essays & Written Questions
            </h1>
            <p className="mx-auto max-w-lg text-sm text-muted-foreground leading-relaxed">
              Short answer and long answer questions generated from your articles. Practice writing structured medical answers.
            </p>
            {selectedYear !== "All" && (
              <p className="mt-2 text-sm font-medium text-primary">{selectedYear} · {loadError ? "—" : filtered.length} essay sets</p>
            )}
          </motion.div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-8">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : loadError ? (
          <div role="alert" className="rounded-2xl border border-amber-500/30 bg-amber-500/5 px-5 py-14 text-center">
            <h2 className="font-serif text-lg font-bold">The essay library could not be loaded</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">Published written questions have not been deleted. The library service is temporarily unavailable.</p>
            <button type="button" onClick={retryLoad} className="mt-4 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">Try again</button>
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-center text-muted-foreground py-16">
            No essays yet for this selection.
          </p>
        ) : (
          <>
            <div className="space-y-3">
              {filtered.slice(0, visibleCount).map((e, i) => (
                <motion.div
                  key={e.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i, 8) * 0.04 }}
                >
                  <Link
                    to={buildEssayPath(e)}
                    className="flex items-center justify-between rounded-2xl border border-border bg-card p-4 sm:p-5 transition-shadow hover:shadow-md"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="font-serif text-sm font-bold text-foreground truncate sm:text-base">{e.title}</h3>
                      <p className="text-xs text-muted-foreground mt-1">
                        {e.category !== "Uncategorized" && (
                          <span className="text-primary">{getCategoryDisplayName(e.category)} · </span>
                        )}
                        SAQs & LAQs
                      </p>
                    </div>
                    <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0" />
                  </Link>
                </motion.div>
              ))}
            </div>
            {filtered.length > visibleCount && (
              <LoadMoreButton onMore={() => setVisibleCount(prev => prev + LOAD_MORE_STEP)} className="mx-auto mt-6 flex items-center gap-2 rounded-xl border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted">
                Load more ({filtered.length - visibleCount} remaining)
                <ChevronDown className="h-4 w-4" />
              </LoadMoreButton>
            )}
          </>
        )}
      </section>
    </div>
  );
}
