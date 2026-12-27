import { supabase } from "@/integrations/supabase/client";
import { orSaved } from "@/lib/savedYear";
import { sanitizeMcqQuestions } from "@/lib/mcq-normalization";
import { isPublicMcqSet } from "@/lib/content-policy";
import { seededRandom, shuffleQuestionOptions } from "../../supabase/functions/_shared/mcqPositions.js";

export interface McqQ { question: string; options: string[]; correct_answer: number; explanation?: string }
export interface McqSetRow { id: string; title: string; slug: string | null; category: string; questions: McqQ[]; exam_year: string | null; source_type: string | null; original_notes: string | null; created_at?: string; owner_id?: string | null }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLS = "id, title, slug, category, questions, exam_year, source_type, original_notes, created_at, owner_id";

/** Finds a published question set from a link: its id, its stored slug, or the clean public slug (the stored one minus the id suffix). */
export const resolveMcqSet = (param: string, mergeVersions = true): Promise<McqSetRow | null> =>
  orSaved<McqSetRow>("mcq_sets", param, () => fetchMcqSet(param, mergeVersions), (row) => {
    if (!isPublicMcqSet(row)) return null;
    const questions = sanitizeMcqQuestions(row.questions) as McqQ[];
    return questions.length ? { ...row, original_notes: null, questions: shuffleOptions(questions, row.id) } : null;
  });

async function fetchMcqSet(param: string, mergeVersions: boolean): Promise<McqSetRow | null> {
  const key = decodeURIComponent(param).trim();
  const q = () => (supabase as any).from("mcq_sets").select(COLS).eq("published", true).is("deleted_at", null);
  let row: any = null;
  if (UUID.test(key)) row = (await q().eq("id", key).maybeSingle()).data;
  if (!row) row = (await q().eq("slug", key).maybeSingle()).data;
  if (!row) {
    const alias = await (supabase as any).from("mcq_set_slug_aliases").select("mcq_set_id").eq("alias", key).maybeSingle();
    if (alias.data?.mcq_set_id) row = (await q().eq("id", alias.data.mcq_set_id).maybeSingle()).data;
  }
  if (!row) {
    const alt = await q().ilike("slug", `${key.replace(/[%_]/g, "")}-%`).order("created_at", { ascending: false }).limit(5);
    row = (alt.data || []).find((r: any) => /^[0-9a-f]{6,12}$/i.test(String(r.slug).slice(key.length + 1))) ?? null;
  }
  if (!row || !isPublicMcqSet(row)) return null;

  let versions: any[] = [row];
  if (mergeVersions) {
    let query = (supabase as any).from("mcq_sets").select(COLS)
      .eq("published", true).is("deleted_at", null)
      .ilike("title", row.title).eq("category", row.category);
    query = row.exam_year ? query.eq("exam_year", row.exam_year) : query.is("exam_year", null);
    query = row.source_type ? query.eq("source_type", row.source_type) : query.is("source_type", null);
    query = row.owner_id ? query.eq("owner_id", row.owner_id) : query.is("owner_id", null);
    const { data: grouped } = await query.order("created_at", { ascending: true }).limit(100);
    if (grouped?.length) versions = grouped.filter(isPublicMcqSet);
  }

  const canonical = versions[0] || row;
  const merged = new Map<string, McqQ>();
  for (const version of versions) {
    const items = sanitizeMcqQuestions(version.questions) as McqQ[];
    for (const item of items) {
      const stem = String(item.question || "").replace(/\s+/g, " ").trim().toLowerCase();
      const options = (item.options || []).map((option) => String(option).replace(/\s+/g, " ").trim().toLowerCase());
      const key = `${stem}| ${options.join("|")}|${item.correct_answer}`;
      const existing = merged.get(key);
      if (!existing || String(item.explanation || "").length > String(existing.explanation || "").length) merged.set(key, item);
    }
  }
  const questions = [...merged.values()];
  return questions.length ? { ...canonical, questions: shuffleOptions(questions, canonical.id) } : null;
}

/** MCQ URLs are always self-paced practice. Timed mode is entered only through the Exam Center. */
export const isExamLike = (_row: Pick<McqSetRow, "title" | "category" | "exam_year" | "source_type">): boolean => false;

/** Mixes the order of each question's options (the answer key moves with them), the same way every time for the same set so a saved session still lines up.
 * Questions whose option order means something keep it (see orderSensitive in supabase/functions/_shared/mcqPositions.js). */
export function shuffleOptions<T extends McqQ>(questions: T[], seed: string): T[] {
  return questions.map((q, qi) => shuffleQuestionOptions(q, seededRandom(`${seed}:${qi}`)) as T);
}
