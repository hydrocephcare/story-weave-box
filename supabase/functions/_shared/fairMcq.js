// One rule for the whole site: nobody may find the right answer by its looks. A question is unfair when its right option is clearly the longest,
// or when a wrong option carries a word like "always" that the right one does not. Used where questions are written, saved, repaired and shown.
const ABSOLUTE = /\b(always|never|only|completely|entirely|invariably|exclusively|solely)\b/i;
const size = (x) => String(x ?? "").replace(/\s+/g, " ").replace(/[\s.;,]+$/, "").trim().length;

/** The right option is clearly longer than every other one. A difference nobody would notice does not count. */
export function standsOut(options, right) {
  if (!Array.isArray(options) || options.length < 3 || !Number.isInteger(right) || right < 0 || right >= options.length) return false;
  const sizes = options.map(size), own = sizes[right], most = Math.max(...sizes.filter((_, i) => i !== right));
  return own - most >= 6 && own > most * 1.12;
}
export const soundsWrong = (options, right) => options.some((x, i) => i !== right && ABSOLUTE.test(x)) && !ABSOLUTE.test(options[right]);

const same = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const words = (x) => same(x).split(" ").filter((w) => w.length > 3);
/** The questions that may be shown. */
export const fairOnly = (list, options = (q) => q.options, right = (q) => q.correct_answer) => list.filter((q) => !standsOut(options(q), right(q)));

export const fairPrompt = (items, subject = "") => `You are a medical examiner. In each question below the right answer can be guessed because it is the longest or most detailed option. Write new wrong options so that nobody can tell the right one by its length, detail or wording.
Rules:
- "right": the same answer with the same meaning. Copy it, or say it in fewer words without losing what makes it correct. Keep every number, unit and drug name.
- "wrong": exactly as many wrong options as asked for. Each is about as long as "right" (at least one is a little longer), equally specific and written in the same grammatical form.
- Every wrong option is definitely wrong for this question, yet is something a student could really confuse with the answer: a neighbouring diagnosis, a drug of a related class, the step before or after, a similar mechanism. Improve the wrong options already there when you can.
- No "always", "never", "only", "all of the above" or "none of the above", no jokes, no option that repeats another.
Return ONLY JSON: {"items":[{"i":0,"right":"...","wrong":["...","..."]}]}
${subject ? `Subject: ${subject}\n` : ""}
${items.map((q, i) => `#${i}\nQUESTION: ${q.question}\nRIGHT: ${q.options[q.correct_answer]}\nWRONG NOW: ${q.options.filter((_, k) => k !== q.correct_answer).join(" | ")}\nWRONG OPTIONS NEEDED: ${q.options.length - 1}\nWHY: ${String(q.explanation || "").slice(0, 300)}`).join("\n\n")}`;

export const blindPrompt = (items) => `Answer these medical examination questions. For each one give the number of the single best option, counting from 0. When two options are both defensible, or none is right, give -1.
Return ONLY JSON: {"answers":[{"i":0,"a":2}]}

${items.map((q, i) => `#${i} ${q.question}\n${q.options.map((o, k) => `${k}) ${o}`).join("\n")}`).join("\n\n")}`;

const readJson = (text) => { const t = String(text ?? ""); try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { return {}; } };
/** The repaired question, or null when the new options are not good enough. The question itself, its answer and its explanation stay as they are. */
export function repaired(q, item) {
  const old = String(q.options[q.correct_answer]), right = String(item?.right ?? "").trim(), wrong = (Array.isArray(item?.wrong) ? item.wrong : []).map((x) => String(x ?? "").replace(/^[A-F][.)]\s+/, "").trim());
  if (!right || wrong.length !== q.options.length - 1 || wrong.some((x) => x.length < 2)) return null;
  const was = new Set(words(`${old} ${q.explanation ?? ""}`)), now = words(right);
  if (now.length && now.filter((w) => was.has(w)).length / now.length < 0.6) return null;
  if ((right.match(/\d+(?:\.\d+)?/g) ?? []).join() !== (old.match(/\d+(?:\.\d+)?/g) ?? []).join()) return null;
  if (/\b(not|no|without)\b/i.test(old) !== /\b(not|no|without)\b/i.test(right)) return null;
  const options = [...wrong]; options.splice(q.correct_answer, 0, right);
  if (new Set(options.map(same)).size !== options.length || options.some((x) => /\b(all|none) of the above\b/i.test(x))) return null;
  if (standsOut(options, q.correct_answer) || soundsWrong(options, q.correct_answer)) return null;
  return { ...q, options, ...("correct_answer_text" in q ? { correct_answer_text: right } : {}) };
}

/** Repairs the unfair questions in a list. `write` and `answer` send a prompt to two AI calls: the second one sees only the question and must still choose the same option. */
export async function repairAll(items, { write, answer, subject = "" }) {
  if (!items.length) return [];
  const made = readJson(await write(fairPrompt(items, subject))).items ?? [], out = items.map(() => null);
  for (const it of made) { const i = Number(it?.i); if (items[i] && !out[i]) out[i] = repaired(items[i], it); }
  const at = out.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  if (!at.length) return out;
  const said = new Map((readJson(await answer(blindPrompt(at.map((i) => out[i])))).answers ?? []).map((x) => [Number(x?.i), Number(x?.a)]));
  at.forEach((i, k) => { if (said.get(k) !== out[i].correct_answer) out[i] = null; });
  return out;
}
/** For new questions: the unfair ones are repaired when that works and left out when it does not. A fault of the AI never lets one through. */
export async function onlyFair(questions, ai) {
  const at = questions.map((q, i) => (standsOut(q.options, q.correct_answer) ? i : -1)).filter((i) => i >= 0);
  if (!at.length) return questions;
  let better = []; try { better = await repairAll(at.slice(0, 10).map((i) => questions[i]), ai); } catch { /* left out below */ }
  const fixed = new Map(at.map((i, k) => [i, better[k] ?? null]));
  return questions.map((q, i) => (fixed.has(i) ? fixed.get(i) : q)).filter(Boolean);
}
