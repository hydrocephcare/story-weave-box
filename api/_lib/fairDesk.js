// Questions whose right answer gives itself away by its length are found, repaired and saved here. Called by scripts/questions/fair-desk.mjs.
import { repairAll, standsOut } from "../../supabase/functions/_shared/fairMcq.js";
import { askGroqDraft, askModel } from "../../supabase/functions/_shared/topicAi.js";

// Real papers keep the options their examiner printed.
const REAL = ["past_paper", "contributed_paper", "scanned_exam", "past_paper_transcription"];
const key = (x) => String(x ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ok = (data) => ({ status: 200, data }), bad = (error) => ({ status: 400, data: { error } });
const usable = (q) => q && typeof q.question === "string" && Array.isArray(q.options) && q.options.length >= 3 && q.options.length <= 6 && q.options.every((x) => typeof x === "string" && x.trim()) && Number.isInteger(q.correct_answer) && q.correct_answer >= 0 && q.correct_answer < q.options.length;
const unfair = (q) => usable(q) && standsOut(q.options, q.correct_answer);

/** Puts the repaired options into a bank. A question that somebody changed meanwhile is left alone. */
export function applyFixes(list, fixes, read = (q) => q, write = (q, f) => ({ ...q, options: f.options, ...("correct_answer_text" in q ? { correct_answer_text: f.options[f.correct_answer] } : {}), ...("correct_option" in q ? { correct_option: undefined } : {}) })) {
  const by = new Map((fixes ?? []).filter((f) => usable(f) && !standsOut(f.options, f.correct_answer)).map((f) => [key(f.question), f]));
  let changed = 0;
  const next = list.map((q) => {
    const now = read(q), f = now && by.get(key(now.question));
    if (!f || !unfair(now) || f.options.length !== now.options.length || f.correct_answer !== now.correct_answer) return q;
    changed++; return write(q, f);
  });
  return { next, changed };
}

export async function fairTask(task, body, { db, env, write = askGroqDraft, answer = askModel }) {
  if (task === "fair-sets") {
    const rows = await db()`SELECT id, title, category, questions FROM public.mcq_sets s
      WHERE published AND deleted_at IS NULL AND jsonb_typeof(questions) = 'array' AND NOT (coalesce(source_type, '') = ANY(${REAL})) AND id > ${String(body.after || "00000000-0000-0000-0000-000000000000")}::uuid
      AND EXISTS (SELECT 1 FROM jsonb_array_elements(questions) q WHERE jsonb_typeof(q->'options') = 'array' AND q->>'correct_answer' ~ '^[0-5]$'
        AND (SELECT max(length(x)) FILTER (WHERE i - 1 = (q->>'correct_answer')::int) - max(length(x)) FILTER (WHERE i - 1 <> (q->>'correct_answer')::int) FROM jsonb_array_elements_text(q->'options') WITH ORDINALITY t(x, i)) >= 6)
      ORDER BY id LIMIT 40`;
    return ok({ sets: rows.map((r) => ({ id: r.id, title: r.title, category: r.category, questions: r.questions.filter(unfair).map(({ question, options, correct_answer, explanation }) => ({ question, options, correct_answer, explanation })) })) });
  }
  if (task === "fair-write") {
    const items = (Array.isArray(body.items) ? body.items : []).slice(0, 10).filter(unfair);
    if (!items.length) return ok({ items: [] });
    const text = async (ask, prompt, more) => { const r = await ask(prompt, { env, plain: true, ...more }); return typeof r === "string" ? r : r?.text ?? JSON.stringify(r); };
    const fixed = await repairAll(items, { subject: String(body.subject || "").slice(0, 120), write: (p) => text(write, p, { timeoutMs: 45000, maxTokens: 3000, temperature: 0.4 }), answer: (p) => text(answer, p, { timeoutMs: 35000, maxTokens: 900, temperature: 0 }) });
    return ok({ items: fixed });
  }
  if (task === "fair-save-set") {
    const [row] = await db()`SELECT questions, updated_at FROM public.mcq_sets WHERE id = ${String(body.id)}::uuid`;
    if (!row) return bad("No such set.");
    const { next, changed } = applyFixes(row.questions, body.fixes);
    if (changed) await db()`UPDATE public.mcq_sets SET questions = ${JSON.stringify(next)}::jsonb WHERE id = ${String(body.id)}::uuid AND updated_at IS NOT DISTINCT FROM ${row.updated_at}`;
    return ok({ changed });
  }
  if (task === "fair-save-topic") {
    const [row] = await db()`SELECT content FROM public.topic_pages WHERE slug = ${String(body.slug)}`;
    if (!Array.isArray(row?.content?.mcqs)) return ok({ changed: 0 });
    const { next, changed } = applyFixes(row.content.mcqs, body.fixes, (q) => ({ question: q.q, options: q.o, correct_answer: q.a }), (q, f) => ({ ...q, o: f.options }));
    if (changed) await db()`UPDATE public.topic_pages SET content = jsonb_set(content, '{mcqs}', ${JSON.stringify(next)}::jsonb) WHERE slug = ${String(body.slug)}`;
    return ok({ changed });
  }
  return null;
}
