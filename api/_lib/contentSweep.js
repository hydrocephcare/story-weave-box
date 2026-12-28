import { cleanNote, refuseNote } from "../../src/lib/noteClean.js";
import { isJunkTopic } from "../../src/lib/topicMeta.js";

// Nightly tidy-up. Hides pages that teach nothing: near-empty notes, copied quiz screens, answer-letter
// lists, notices, AI replies, tiny question sets and topics named after a file. Hiding only sets
// published = false, so an administrator can bring any of them back, and a page brought back is left alone.
const BATCH = 80;
export const MAX_HIDDEN_PER_RUN = 25;
const MIN_WORDS = 250;      // new notes need 350; a real short note already on the site may stay
const NO_KEY = /no answer key|not include an answer key|contains no answer key|answers have not been invented/i;
const MIN_QUESTIONS = 8, MIN_CARDS = 6;

const list = (value) => { try { const v = typeof value === "string" ? JSON.parse(value) : value; return Array.isArray(v) ? v : []; } catch { return []; } };

/** Reasons to hide a stored note. Empty when it may stay. */
export function weakNote(row) {
  const about = { title: row.title, existing: true };
  const reasons = refuseNote(row.content, about).filter((r) => r !== "under 350 real words");
  const words = (cleanNote(String(row.content ?? ""), about).replace(/https?:\/\/\S+/g, " ").match(/[A-Za-z][A-Za-z'’-]+/g) ?? []).length;
  if (words < MIN_WORDS) reasons.push(`only ${words} words`);
  // a copied question paper that says itself that it has no answers, and has none
  const text = String(row.content ?? "");
  if (NO_KEY.test(text) && (text.match(/model answer|answer\s*:|\*\*answer|correct answer/gi) ?? []).length < 3) reasons.push("questions without answers");
  return reasons;
}

/** Reasons to hide a stored question set, card deck or essay paper. */
export function weakSet(kind, row) {
  if (kind === "mcq_sets") {
    const good = list(row.questions).filter((q) => String(q?.question ?? "").trim().length > 8 && list(q?.options).filter((o) => String(o ?? "").trim()).length >= 2).length;
    return good < MIN_QUESTIONS ? [`only ${good} usable questions`] : [];
  }
  if (kind === "flashcard_sets") {
    const good = list(row.cards).filter((c) => String(c?.front ?? c?.question ?? "").trim() && String(c?.back ?? c?.answer ?? "").trim()).length;
    return good < MIN_CARDS ? [`only ${good} usable cards`] : [];
  }
  const asked = [...list(row.short_answer_questions), ...list(row.long_answer_questions)].filter((q) => String(q?.question ?? q ?? "").trim().length > 8);
  if (!asked.length) return ["no questions"];
  // the answer may be stored under either name
  return asked.some((q) => String(q?.answer || q?.model_answer || "").trim().length > 15) ? [] : ["no answers"];
}

/** Reasons to hide a paper a student shared: a course outline is not a paper, and a failed scan cannot be read. */
export function weakPaper(row) {
  const words = (String(row.content ?? "").match(/[A-Za-z][A-Za-z'’-]{2,}/g) ?? []).length;
  if (/\bcourse (outline|curriculum)\b/i.test(`${row.title ?? ""} ${String(row.content ?? "").slice(0, 200)}`)) return ["a course outline, not a paper"];
  return words < 250 && Number(row.question_count || 0) < 5 ? [`only ${words} readable words`] : [];
}

const SOURCES = {
  articles: "SELECT id,title,slug,content FROM public.articles WHERE published=true AND deleted_at IS NULL AND id > $1::uuid ORDER BY id LIMIT $2",
  mcq_sets: "SELECT id,title,slug,questions FROM public.mcq_sets WHERE published=true AND deleted_at IS NULL AND id > $1::uuid ORDER BY id LIMIT $2",
  flashcard_sets: "SELECT id,title,slug,cards FROM public.flashcard_sets WHERE published=true AND deleted_at IS NULL AND id > $1::uuid ORDER BY id LIMIT $2",
  essays: "SELECT id,title,slug,short_answer_questions,long_answer_questions FROM public.essays WHERE published=true AND deleted_at IS NULL AND id > $1::uuid ORDER BY id LIMIT $2",
};
export const SWEEP_KINDS = [...Object.keys(SOURCES), "topic_pages", "contributed_papers"];
const MAX_SAME_ESSAYS = 5; // sets with one title share one page, so more than this only repeats it

/** A writer that died must not keep a page off the site: one that can be read goes back, an empty one waits to be written again. */
export async function restoreStuckTopics(sql) {
  return sql.query(`UPDATE public.topic_pages SET content = content - 'partial',
      status = CASE WHEN jsonb_typeof(content->'sections') = 'array' THEN 'published' ELSE 'failed' END, updated_at = now()
    WHERE status = 'generating' AND updated_at < now() - interval '30 minutes' RETURNING slug`);
}

/** One batch. The caller repeats with the returned cursor until done is true. */
export async function sweepBatch(sql, { kind, after = "", dryRun = false, room = MAX_HIDDEN_PER_RUN }) {
  if (!SWEEP_KINDS.includes(kind)) throw Object.assign(new Error("Unsupported sweep kind."), { status: 400 });
  await sql.query(`CREATE TABLE IF NOT EXISTS public.content_sweep_log (
    kind text NOT NULL, item_id text NOT NULL, title text, slug text, reasons text[] NOT NULL,
    hidden_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (kind, item_id))`);

  if (kind === "topic_pages") {
    if (!dryRun) await restoreStuckTopics(sql);
    const rows = await sql.query("SELECT slug,name FROM public.topic_pages WHERE status='published'");
    const weak = rows.filter((r) => isJunkTopic(r.name)).slice(0, Math.max(0, room));
    const hidden = weak.map((r) => ({ id: r.slug, title: r.name, slug: r.slug, reasons: ["not a real topic name"] }));
    if (!dryRun) for (const h of hidden) {
      await log(sql, kind, h);
      await sql.query("UPDATE public.topic_pages SET status='rejected', updated_at=now() WHERE slug=$1 AND status='published'", [h.slug]);
    }
    return { kind, checked: rows.length, hidden, done: true };
  }

  if (kind === "contributed_papers") {
    const rows = await sql.query("SELECT id,title,slug,content,question_count FROM public.contributed_papers WHERE status='published' AND id::text NOT IN (SELECT item_id FROM public.content_sweep_log WHERE kind=$1)", [kind]);
    const hidden = rows.map((row) => ({ id: String(row.id), title: row.title, slug: row.slug, reasons: weakPaper(row) })).filter((h) => h.reasons.length).slice(0, Math.max(0, room));
    if (!dryRun) for (const h of hidden) {
      await log(sql, kind, h);
      await sql.query("UPDATE public.contributed_papers SET status='hidden' WHERE id=$1::uuid AND status='published'", [h.id]);
    }
    return { kind, checked: rows.length, hidden, done: true };
  }

  const start = /^[0-9a-f-]{36}$/i.test(after) ? after : "00000000-0000-0000-0000-000000000000";
  const rows = await sql.query(SOURCES[kind], [start, BATCH]);
  const ids = rows.map((r) => String(r.id));
  const seen = new Set((await sql.query("SELECT item_id FROM public.content_sweep_log WHERE kind=$1 AND item_id = ANY($2::text[])", [kind, ids])).map((r) => r.item_id));
  const extra = kind === "essays" && ids.length ? new Set((await sql.query(`SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY lower(title) ORDER BY length(short_answer_questions::text) + length(long_answer_questions::text) DESC, id) n
    FROM public.essays WHERE published=true AND deleted_at IS NULL) t WHERE n > ${MAX_SAME_ESSAYS} AND id = ANY($1::uuid[])`, [ids])).map((r) => String(r.id))) : new Set();
  const hidden = [];
  for (const row of rows) {
    if (hidden.length >= room) break;
    if (seen.has(String(row.id))) continue; // hidden once and brought back by a person
    const reasons = kind === "articles" ? weakNote(row) : weakSet(kind, row);
    if (extra.has(String(row.id))) reasons.push("repeats a set with the same title");
    if (reasons.length) hidden.push({ id: String(row.id), title: row.title, slug: row.slug, reasons });
  }
  if (!dryRun) for (const h of hidden) {
    await log(sql, kind, h);
    await sql.query(`UPDATE public.${kind} SET published=false, updated_at=now() WHERE id=$1::uuid AND published=true`, [h.id]);
  }
  return { kind, checked: rows.length, hidden, done: rows.length < BATCH, after: ids.at(-1) ?? null };
}

const log = (sql, kind, h) => sql.query(
  "INSERT INTO public.content_sweep_log(kind,item_id,title,slug,reasons) VALUES($1,$2,$3,$4,$5::text[]) ON CONFLICT (kind,item_id) DO NOTHING",
  [kind, h.id, h.title, h.slug, h.reasons]);
