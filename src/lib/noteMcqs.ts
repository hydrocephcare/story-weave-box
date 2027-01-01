import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { sanitizeMcqQuestions } from "@/lib/mcq-normalization";
import { buildMcqPath } from "@/lib/store";
import type { PracticeMcq } from "@/components/TopicPractice";

/** The question set that was made from this note, so the questions are on the page itself and not only behind a link. */
export function useNoteMcqs(articleId?: string): PracticeMcq[] {
  const [list, setList] = useState<PracticeMcq[]>([]);
  useEffect(() => {
    let on = true;
    setList([]);
    if (!articleId) return;
    void Promise.resolve((supabase as any).from("mcq_sets").select("id,title,slug,category,questions").eq("published", true).is("deleted_at", null).eq("source_reference", articleId).order("created_at", { ascending: true }).limit(1)).then(({ data }: { data: any[] | null }) => {
      const set = data?.[0];
      if (!on || !set) return;
      const questions = sanitizeMcqQuestions(set.questions) as { question: string; options: string[]; correct_answer: number; explanation?: string }[];
      setList(questions.map((q) => ({ q: q.question, o: q.options, a: q.correct_answer, e: q.explanation ?? "", u: buildMcqPath(set), s: "this question set" })));
    }, () => undefined);
    return () => { on = false; };
  }, [articleId]);
  return list;
}
