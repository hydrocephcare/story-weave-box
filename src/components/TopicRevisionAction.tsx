import { useState } from "react";
import { BookOpen, Loader2 } from "lucide-react";
import { openTopicRevisionForMcq } from "@/lib/topicRevision";

export default function TopicRevisionAction({
  question, explanation, correctAnswer, category, options, compact = false,
}: {
  question: string;
  explanation?: string;
  correctAnswer?: string;
  category?: string;
  options?: string[];
  compact?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const open = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await openTopicRevisionForMcq({ question, explanation, correctAnswer, category, options });
    } finally {
      setLoading(false);
    }
  };
  return (
    <button type="button" onClick={open} disabled={loading}
      className={compact
        ? "mt-2 inline-flex items-center gap-1.5 rounded-full border border-primary/30 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/5 disabled:opacity-60"
        : "mt-3 inline-flex min-h-10 items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-2 text-sm font-bold text-primary transition hover:bg-primary/10 disabled:opacity-60"}
      aria-label="Revise the full medical topic behind this question">
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}
      {loading ? "Finding topic…" : "Revise this topic"}
    </button>
  );
}
