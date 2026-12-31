// Kiswahili versions of the answers to common health questions. A page is cut into its headings, paragraphs, list lines and table cells; each is translated,
// checked by rules (the same marks, the same figures), read by a second model beside the English, and put back in its place. Figures can therefore never change.
import { askGroqDraft, askGeminiReview, extractJson } from "../../supabase/functions/_shared/topicAi.js";
import { KISWAHILI_CATEGORY, QUESTIONS_CATEGORY, headingId, readNewsTags, readingMinutes } from "./newsHtml.js";
import { addressOf } from "./newsDesk.js";

const BLOCK = /<(h2|h3|p|li|th|td)([^>]*)>([\s\S]*?)<\/\1>/g;
/** Headings and phrases that always read the same. */
export const FIXED = { "When to see a doctor": "Wakati wa kumwona daktari", "Common questions": "Maswali ya kawaida" };

/** The parts of an answer in reading order: title, summary, key points, then the article without its section for medical students. */
export function partsOf(row) {
  const info = readNewsTags(row.tags) ?? { key: [], pictures: [] };
  const content = String(row.content || "").replace(/<h2[^>]*>For medical students<\/h2>[\s\S]*?(?=<h2|$)/i, "").trim();
  return { content, head: 2 + info.key.length + info.pictures.length, items: [row.title, row.meta_description || "", ...info.key, ...info.pictures.map((p) => p.caption), ...[...content.matchAll(BLOCK)].map((m) => m[3])] };
}
const tagsOf = (s) => (String(s).match(/<[^>]+>/g) ?? []).join("");
const digits = (s) => (String(s).replace(/<[^>]+>|&#?\w+;/g, " ").match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,(?=\d{3}\b)/g, "").replace(",", ".")).sort();
const WORDS = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
const SWAHILI = /(?:^|[^a-z])(?:ya|na|wa|kwa|ni|la|za|katika|cha|vya|au|kama|hii|huu|yako|wako|mwa|kuwa|si|pa|ku\w+|una\w+|ina\w+|wana\w+|m\w+|ha\w+|vi\w+|ma\w+|u\w+|ki\w+|ma\w+)(?![a-z])/i;

/** What is wrong with one translated part, or "". */
export function partProblem(en, sw) {
  const a = String(en ?? "").trim(), b = String(sw ?? "").trim();
  if (!a) return "";
  if (!b) return "It is missing.";
  if (tagsOf(a) !== tagsOf(b)) return "Keep every HTML tag in the same order.";
  const have = digits(b), low = a.toLowerCase();
  for (const n of digits(a)) { const i = have.indexOf(n); if (i < 0) return `The figure ${n} is missing.`; have.splice(i, 1); }
  const extra = have.find((n) => !new RegExp(`\\b${WORDS[Number(n)] ?? "\u0000"}\\b`).test(low));
  if (extra) return `The figure ${extra} is not in the English.`;
  if (b.length > a.length * 2.4 + 40 || b.length < a.length * 0.4) return "It is much longer or shorter than the English.";
  if (a.replace(/<[^>]+>/g, "").length > 45 && (a === b || !SWAHILI.test(b))) return "It is not in Kiswahili.";
  return "";
}

const clean = (v) => String(v ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/\s+/g, " ").trim();
/** The numbers of the parts that go into one request: as many as fit from `from` on. */
export function portion(items, from, max = 5200) {
  const out = []; let size = 0;
  for (let i = from; i < items.length && out.length < 45; i++) { if (out.length && size + items[i].length > max) break; size += items[i].length; out.push(i); }
  return out;
}

const RULES = `- Kiswahili sanifu as spoken in Kenya: warm, clear, everyday words, the way a good nurse explains to a patient. Address the reader as "wewe".
- Translate the meaning, not word by word. Nothing added, nothing left out, no warning made weaker.
- Use the usual Kenyan health words (kisukari, shinikizo la damu, kifua kikuu, homa ya matumbo, figo, ini, chanjo, dawa za kuua bakteria). When a medical term has no common Kiswahili word, explain it and keep the English in brackets once.
- Write every figure with the same digits and the same unit. Keep every HTML tag exactly where it belongs. Names of medicines and organisations stay as they are.`;

export async function translatePart(body, row, env, ask = askGroqDraft) {
  const { items } = partsOf(row), only = Array.isArray(body.only) ? body.only.map(Number).filter((i) => Number.isInteger(i) && items[i] !== undefined).slice(0, 45) : null;
  const list = only ?? portion(items, Math.max(0, Number(body.from) || 0));
  if (!list.length) return { status: 200, data: { lines: {}, next: null, total: items.length } };
  const why = body.why && typeof body.why === "object" ? body.why : {};
  const answer = await ask(`Translate the numbered parts of a health page from English into Kiswahili for readers in Kenya.
${RULES}
Reply with ONLY one JSON object whose names are the numbers: {"${list[0]}":"tafsiri", ...} with all ${list.length} parts.

${list.map((i) => `${i}: ${items[i]}${why[i] ? `   [last time: ${clean(why[i]).slice(0, 120)}]` : ""}`).join("\n")}`, { env, timeoutMs: 85000, maxTokens: 6500, temperature: 0.2 });
  const got = extractJson(answer.text) ?? {}, lines = {}, problems = {};
  for (const i of list) { const sw = FIXED[items[i]] ?? clean(got[i]); lines[i] = sw; const p = partProblem(items[i], sw); if (p) problems[i] = p; }
  const last = list.at(-1) + 1;
  return { status: 200, data: { lines, problems, next: only || last >= items.length ? null : last, total: items.length } };
}

/** A second model reads both languages side by side and gives a better wording for every part that is wrong. */
export async function reviewPart(body, row, env, ask = askGeminiReview) {
  const { items } = partsOf(row), lines = body.lines ?? {}, list = portion(items, Math.max(0, Number(body.from) || 0), 9000);
  const answer = await ask(`You are a Kenyan health editor who knows English and Kiswahili sanifu well. Compare each Kiswahili part with its English.
Report only parts where the Kiswahili says something different, leaves out or weakens a warning, uses a wrong medical word, or cannot be understood by an ordinary reader. Matters of taste are not mistakes.
${RULES}
Reply with ONLY one JSON object: {"wrong":[{"n":12,"better":"the whole part again in correct Kiswahili"}]}. Nothing wrong: {"wrong":[]}

${list.map((i) => `${i} EN: ${items[i]}\n${i} SW: ${clean(lines[i])}`).join("\n")}`, { env, timeoutMs: 85000, maxTokens: 5000, temperature: 0.1 });
  const parsed = extractJson(answer.text);
  if (!parsed || !Array.isArray(parsed.wrong)) return { status: 503, data: { error: "The review could not be read; timeout or busy provider." } };
  const better = {}, unsure = [];
  for (const x of parsed.wrong) { const i = Number(x?.n); if (!list.includes(i)) continue; const t = clean(x.better); if (t === clean(lines[i])) continue; if (partProblem(items[i], t)) unsure.push(i); else better[i] = t; }
  const last = (list.at(-1) ?? items.length) + 1;
  return { status: 200, data: { better, unsure, read: list.length, next: last >= items.length ? null : last } };
}

/** The Kiswahili page made of the English page and the translated parts. */
export function kiswahiliRow(row, lines) {
  const { items, content, head } = partsOf(row), info = readNewsTags(row.tags), at = (i) => clean(lines[i]);
  const problems = items.map((en, i) => [i, partProblem(en, at(i))]).filter(([, p]) => p);
  if (problems.length) return { problems };
  let i = head;
  const html = content.replace(BLOCK, (all, tag, attrs) => { const text = at(i++); return `<${tag}${/\bid="/.test(attrs) ? ` id="${headingId(text.replace(/<[^>]+>/g, ""))}"` : attrs}>${text}</${tag}>`; });
  let k = 2, p = 2 + info.key.length;
  const tags = row.tags.filter((t) => !/^(?:event|updated|lang|of):/.test(t)).map((t) => {
    if (t.startsWith("key:")) return `key:${encodeURIComponent(at(k++))}`;
    if (t.startsWith("picture:")) { const x = t.slice(8).split("|"); x[1] = encodeURIComponent(at(p++)); return `picture:${x.join("|")}`; }
    return t;
  });
  const title = at(0);
  return { problems: [], row: { title, slug: addressOf(title), content: html, category: KISWAHILI_CATEGORY, meta_title: title.length <= 60 ? title : null, meta_description: at(1), cover_image_url: row.cover_image_url, reading_time_minutes: readingMinutes(html), tags: [...tags, "lang:sw", `of:${row.slug}`] } };
}

const load = async (db, slug) => (await db`SELECT id, slug, title, content, meta_description, cover_image_url, tags FROM public.stories WHERE slug = ${String(slug || "")} AND category = ${QUESTIONS_CATEGORY} AND published = true AND deleted_at IS NULL LIMIT 1`)[0];
export async function kiswahiliTask(task, body, { db, env }) {
  if (task === "news-sw-list") {
    const sql = db(), [answers, done] = await Promise.all([
      sql`SELECT slug, title, tags, created_at FROM public.stories WHERE category = ${QUESTIONS_CATEGORY} AND published = true AND deleted_at IS NULL AND slug IS NOT NULL ORDER BY created_at LIMIT 5000`,
      sql`SELECT tags, created_at FROM public.stories WHERE category = ${KISWAHILI_CATEGORY} AND deleted_at IS NULL LIMIT 5000`]);
    const have = new Set(done.map((r) => readNewsTags(r.tags)?.of));
    return { status: 200, data: { waiting: answers.filter((a) => !have.has(a.slug) && !(a.tags ?? []).includes("ask:medics")).map((a) => ({ slug: a.slug, title: a.title })), done: done.length, today: done.filter((r) => Date.now() - Date.parse(r.created_at) < 86_400_000).length } };
  }
  const row = await load(db(), body.slug);
  if (!row) return { status: 404, data: { error: "No such answer." } };
  if (task === "news-sw-draft") return translatePart(body, row, env);
  if (task === "news-sw-check") return reviewPart(body, row, env);
  if (task !== "news-sw-save") return null;
  const made = kiswahiliRow(row, body.lines ?? {});
  if (made.problems.length) return { status: 422, data: { error: "The translation is held: it did not pass the checks.", problems: made.problems.slice(0, 20) } };
  const sql = db(), r = made.row, of = `of:${row.slug}`;
  const twin = await sql`SELECT slug FROM public.stories WHERE category = ${KISWAHILI_CATEGORY} AND deleted_at IS NULL AND ${of} = ANY(tags) LIMIT 1`;
  if (twin.length) return { status: 200, data: { skipped: "This answer is already in Kiswahili." } };
  const taken = await sql`SELECT 1 FROM public.stories WHERE slug = ${r.slug} LIMIT 1`, slug = taken.length ? `${r.slug}-sw` : r.slug;
  await sql`INSERT INTO public.stories (title, slug, content, category, published, meta_title, meta_description, cover_image_url, og_image_url, reading_time_minutes, tags)
    VALUES (${r.title}, ${slug}, ${r.content}, ${r.category}, true, ${r.meta_title}, ${r.meta_description}, ${r.cover_image_url}, ${r.cover_image_url}, ${r.reading_time_minutes}, ${r.tags})`;
  return { status: 200, data: { saved: true, slug } };
}
