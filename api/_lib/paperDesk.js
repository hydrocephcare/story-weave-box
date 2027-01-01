// Writes the model answers that past papers of the other courses still lack, a few questions at a time. Called by scripts/questions/paper-answers.mjs.
import { askGroqDraft } from "../../supabase/functions/_shared/topicAi.js";

const SIZE = 5;
export const answersPrompt = (rows) => `You write model answers for university exam questions. Write one answer for each question below.
Rules:
- Short lines that each start with "- ". A bold lead-in such as **Causes** may group them. No long paragraphs and no tables.
- Size to the marks: about one point for each mark. When no marks are shown, give 5 to 8 points.
- When a question asks for a number of items, give exactly that many.
- When a question asks for program code, give short, complete code between lines of three backticks, then two or three points that explain it.
- When a question asks for a drawing, say what it shows and list its labels. Show the working of a calculation.
- Use standard textbook facts. Never invent figures, laws or references. Do not repeat the question.
Begin each answer with a line that holds only ### and the number of the question.

${rows.map((r, i) => `### ${i + 1}\nSubject: ${r.unit}${r.marks ? `, ${r.marks} marks` : ""}\n${r.question}`).join("\n\n")}`;

/** The answers in the order of the questions; null where none came back or it is too short to help. */
export function readAnswers(text, count) {
  const out = Array(count).fill(null);
  for (const part of String(text ?? "").split(/^#{2,4}\s*(?=\d+\b)/m).slice(1)) {
    const n = Number.parseInt(part, 10), body = part.replace(/^\d+[^\n]*\n?/, "").trim();
    if (n >= 1 && n <= count && !out[n - 1] && body.length >= 60 && /^\s*(?:[-*]\s|\*\*|```)/m.test(body)) out[n - 1] = body;
  }
  return out;
}

export async function paperTask(task, _body, { db, env, write = askGroqDraft }) {
  if (task !== "paper-answers") return null;
  const sql = db();
  // the ones tried longest ago come first, so a question the AI cannot answer never holds up the rest
  const rows = await sql`SELECT slug, qkey, unit, marks, question FROM public.paper_answers WHERE answer IS NULL AND length(question) > 20 ORDER BY seen_at NULLS FIRST, slug, idx LIMIT ${SIZE}`;
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM public.paper_answers WHERE answer IS NULL AND length(question) > 20`;
  if (!rows.length) return { status: 200, data: { asked: 0, saved: 0, left: 0 } };
  const said = await write(answersPrompt(rows), { env, plain: true, timeoutMs: 45000, maxTokens: 4500, temperature: 0.3 });
  const answers = readAnswers(typeof said === "string" ? said : said?.text, rows.length);
  let saved = 0;
  for (const [i, r] of rows.entries()) {
    if (answers[i]) { await sql`UPDATE public.paper_answers SET answer = ${answers[i]}, answered_at = now() WHERE slug = ${r.slug} AND qkey = ${r.qkey} AND answer IS NULL`; saved++; }
    else await sql`UPDATE public.paper_answers SET seen_at = now() WHERE slug = ${r.slug} AND qkey = ${r.qkey}`;
  }
  return { status: 200, data: { asked: rows.length, saved, left: n - saved } };
}
