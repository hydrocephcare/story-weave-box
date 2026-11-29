// A second AI reads medical study material the way a strict senior clinician would and lists what is wrong. It is used on the notes, the topic pages
// and the deep exam notes, so a page that carries a wrong threshold, a wrong first-line drug or an MCQ whose marked answer is wrong does not get the
// "AI cross-checked" mark. This is a safety net, not a doctor's review, and the site says so. Plain JS (no Deno or Node APIs) so scripts and edge code share it.
import { askGeminiModel, extractJson, generateDeepWithFallback } from "./topicAi.js";

export const CHECK_RULES = `Check for the following clinical and factual errors, plus critical omissions specified in an optional subject-specific coverage plan. Do not flag stylistic preferences or irrelevant headings:
- a wrong number, unit or threshold (for example a diagnostic cut-off, a duration, a ratio) compared with current standard guidelines (WHO, Kenya MoH, EASL/AASLD, KDIGO, ESC/AHA, BTS and similar);
- a wrong first-line drug or step, or advice that could harm a patient;
- a sign, test, score or eponym that is misnamed or described wrongly;
- the same fact written two different ways in the same text (for example "> 250" in one place and ">= 250" in another);
- a multiple-choice question whose marked answer is wrong, or that has two defensible answers, or whose answer is not one of the options;
- a mnemonic or acronym that is not a real, widely taught one (an invented acronym is a serious error);
- a cause, table row or line that makes no clinical sense;
- a missing safety caveat that a student could be hurt by learning without it.
Do not comment on style, length or formatting. Do not suggest additions that are merely nice to have.
Be CERTAIN before you flag anything. If the text already says what you would say, it is correct: do not flag it. Your "fix" must say something DIFFERENT from the text. Units such as cells/µL and cells/mm³ are the same unit. Ignore missing units when the unit is stated nearby.`;

export function buildCheckPrompt({ title, kind = "note", text, coveragePlan = "" }) {
  return `You are a strict senior consultant checking a ${kind} titled "${title}" written for medical students in Kenya and similar settings. Another AI wrote it, so assume it can contain confident mistakes.
${CHECK_RULES}
${coveragePlan ? `\nSUBJECT-SPECIFIC COVERAGE PLAN:\n${coveragePlan}\nCheck whether the article substantively covers each relevant area. Report important omissions as medium issues with a concrete fix, setting where to "Missing coverage: [area]". These omission issues do not require a quotation from the text. Do not demand irrelevant sections.\n` : ""}
Reply with ONLY one JSON object: {"verdict": "ok" or "issues", "issues": [{"severity": "high" or "medium" or "low", "where": "the section, or a short quote under 120 characters", "problem": "what is wrong, in one sentence", "fix": "the correct statement, in one sentence"}]}
"high" = wrong in a way that would lose marks or harm a patient; "medium" = misleading or inconsistent; "low" = minor. If you find nothing wrong, reply {"verdict": "ok", "issues": []}. Never invent a problem to look useful.

TEXT TO CHECK:
${String(text).slice(0, 15000)}`;
}

const clip = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function sanitizeCheck(raw) {
  const issues = (Array.isArray(raw?.issues) ? raw.issues : []).map((x) => ({
    severity: ["high", "medium", "low"].includes(x?.severity) ? x.severity : "low",
    where: clip(x?.where, 140), problem: clip(x?.problem, 300), fix: clip(x?.fix, 300),
  })).filter((x) => x.problem.length >= 8).slice(0, 25);
  const high = issues.filter((x) => x.severity === "high").length;
  const medium = issues.filter((x) => x.severity === "medium").length;
  // a page is "validated" only when nothing serious was found
  return { validated: high === 0 && medium === 0, high, medium, issues };
}

/** A second look at what the first pass claimed: each claim is kept only if a fresh read agrees it is a real error in the text. */
export async function verifyIssues({ text, issues, env, fetchImpl = fetch, timeoutMs = 50000 }) {
  if (!issues.length) return issues;
  const list = issues.map((x, i) => `${i + 1}. [${x.where}] claimed problem: ${x.problem} | claimed fix: ${x.fix}`).join("\n");
  const prompt = `You are a senior consultant. A junior reviewer claims the problems below exist in the TEXT. Many such claims are wrong: the reviewer may have misread, or the text may already say exactly what the reviewer wants. For each claim decide if it is a REAL error in the TEXT according to current standard guidelines.

CLAIMS:
${list}

TEXT:
${String(text).slice(0, 15000)}

Reply with ONLY one JSON object: {"real": [numbers of the claims that are real errors]}`;
  // Re-check with Gemini directly; the verifier must remain independent of Groq generation.
  const r = await askGeminiModel(prompt, { env, fetchImpl, timeoutMs, maxTokens: 800 });
  const json = extractJson(r.text);
  if (!json) return issues;
  const keep = new Set((json.real ?? []).map(Number));
  return issues.filter((_, i) => keep.has(i + 1));
}

/** Splits long text at "##" headings into pieces of about 14,000 characters, so each answer stays short and accurate. */
export function chunkText(text, max = 14000) {
  const parts = String(text).split(/(?=^##\s)/m);
  const out = [];
  let cur = "";
  for (const p of parts) {
    if (cur && cur.length + p.length > max) { out.push(cur); cur = ""; }
    cur += p;
  }
  if (cur.trim()) out.push(cur);
  return out.length ? out : [""];
}

/** Checks the whole text (in pieces) with the AI keys in env; returns { validated, high, medium, issues, model }. Throws when no answer could be had. */
export async function checkContent({ title, kind = "note", text, env, fetchImpl = fetch, timeoutMs = 50000, coveragePlan = "" }) {
  let model = "";
  const pieces = chunkText(text).filter((p) => p.trim());
  const results = await Promise.all(pieces.map(async (piece) => {
    const r = await askGeminiModel(buildCheckPrompt({ title, kind, text: piece, coveragePlan }), { env, fetchImpl, timeoutMs, maxTokens: 3500 });
    model = r.model;
    const json = extractJson(r.text);
    if (!json) throw new Error("no JSON in the reply");
    const found = sanitizeCheck(json).issues.filter((x) => x.severity !== "low");
    const omissions = found.filter((x) => /^missing coverage:/i.test(x.where));
    const factual = found.filter((x) => !/^missing coverage:/i.test(x.where));
    const verified = await verifyIssues({ text: piece, issues: factual, env, fetchImpl, timeoutMs });
    return [...verified, ...omissions];
  }));
  return { ...sanitizeCheck({ issues: results.flat() }), model, at: new Date().toISOString().slice(0, 10) };
}

/** The deep notes as plain text for the cross-check: sections, then viva questions, MCQs, cases, numbers and mistakes. */
export function deepToText(deep) {
  const sec = (deep.sections ?? []).map((x) => `## ${x.h}\n${x.p ?? ""}\n${(x.b ?? []).join("\n")}\n${(x.t ?? []).map((r) => `${r.a}: ${r.b}`).join("\n")}`);
  const viva = (deep.vivas ?? []).map((x) => `Q: ${x.q}\nA: ${x.a}`).join("\n") || (deep.exam ?? []).join("\n");
  const mcq = (deep.mcqs ?? []).map((x) => `MCQ: ${x.q}\n${x.o.map((o, i) => `${"ABCD"[i]}. ${o}`).join("\n")}\nMarked answer: ${"ABCD"[x.a]}. ${x.e}`).join("\n");
  const cases = (deep.cases ?? []).map((c) => `Case: ${c.v}\n${c.qs.map((x) => `Q: ${x.q}\nA: ${x.a}`).join("\n")}`).join("\n");
  return [...sec, `## Numbers to memorise\n${(deep.facts ?? []).join("\n")}`, `## Viva questions\n${viva}`, `## MCQs\n${mcq}`, `## Cases\n${cases}`, `## Common mistakes\n${(deep.mistakes ?? []).join("\n")}`].join("\n\n");
}

/** Letters and digits only, lower case: so a quote and the text it came from can be compared. */
const norm = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Cuts out every bullet, row, question or fact that a flagged issue points at (matched by its quoted text). Returns { deep, removed }. */
export function dropFlagged(deep, issues) {
  const keys = issues.map((x) => norm(x.where)).filter((k) => k.length >= 18).map((k) => k.slice(0, 40));
  let removed = 0;
  const hit = (...texts) => { const n = norm(texts.join(" ")); const bad = keys.some((k) => n.includes(k)) || texts.some((t) => { const m = norm(t).slice(0, 40); return m.length >= 18 && issues.some((x) => norm(x.where).includes(m)); }); if (bad) removed++; return bad; };
  const out = { ...deep };
  out.sections = (deep.sections ?? []).map((x) => ({ ...x, b: (x.b ?? []).filter((t) => !hit(t)), t: (x.t ?? []).filter((r) => !hit(r.a, r.b)) })).filter((x) => x.p || x.b.length || x.t.length);
  out.facts = (deep.facts ?? []).filter((t) => !hit(t));
  out.mnemonics = (deep.mnemonics ?? []).filter((m) => !hit(m.n, m.t));
  out.vivas = (deep.vivas ?? []).filter((v) => !hit(v.q, v.a));
  out.mcqs = (deep.mcqs ?? []).filter((m) => !hit(m.q, ...m.o, m.e));
  out.cases = (deep.cases ?? []).map((c) => ({ ...c, qs: c.qs.filter((x) => !hit(x.q, x.a)) })).filter((c) => c.qs.length >= 2 && !hit(c.v));
  out.mistakes = (deep.mistakes ?? []).filter((t) => !hit(t));
  out.exam = out.vivas.slice(0, 14).map((x) => x.q + " — " + x.a);
  return { deep: out, removed };
}

/**
 * Writes the deep notes, has a second AI check them, and if the check finds a serious error writes them once more with the errors listed.
 * If a serious error is still there, the flagged statements are cut out and the rest is published when enough remains.
 * Returns the notes with the date they passed. Throws when too little would be left (nothing wrong is ever published).
 */
/** Attach auditable evidence from the independent Gemini check before persistence. */
export function attachDeepReviewEvidence(deep, review) {
  if (!review?.validated || !review?.model || !review?.at) {
    throw new Error("Deep notes cannot be marked reviewed without a successful Gemini check.");
  }
  return {
    ...deep,
    checked: review.at,
    reviewStatus: "passed",
    reviewModel: review.model,
    reviewedAt: review.at,
  };
}

export async function generateCheckedDeep(input, env, fetchImpl = fetch, budgetMs = 600000) {
  let fixes = [];
  let deep = null;
  let last = null;
  const t0 = Date.now();
  for (let round = 0; round < 2; round++) {
    // a second write only when there is time left inside the caller's limit (a web request has about a minute)
    if (round > 0 && Date.now() - t0 > budgetMs * 0.5) break;
    deep = await generateDeepWithFallback({ ...input, fixes }, env);
    last = await checkContent({ title: input.name, kind: "deep exam notes", text: deepToText(deep), env, fetchImpl });
    if (last.validated) return attachDeepReviewEvidence(deep, last);
    fixes = last.issues.filter((x) => x.severity !== "low").map((x) => x.problem + " Correct: " + x.fix);
  }
  const unresolved = (last?.issues ?? []).map((x) => `[${x.severity}] ${x.where}: ${x.problem} — ${x.fix}`).join(" | ");
  throw new Error("Deep notes held back: Gemini did not clear every high/medium finding after correction. " + unresolved.slice(0, 500));
}
