import { askGroqDraft } from "../../supabase/functions/_shared/topicAi.js";
import { checkContent, chunkText } from "../../supabase/functions/_shared/contentCheck.js";
import { isBank, kindOf } from "./blogPolishCore.js";
import { cleanNote, noteFaults, refuseNote } from "../../src/lib/noteClean.js";
import { formatArticleBlueprint, getArticleBlueprint } from "./articleBlueprint.js";

const thinnessIssues = (text, article = {}) => {
  if (kindOf(text) !== "note") return [];
  const source = String(text);
  const blueprint = getArticleBlueprint(article.title, article.category);
  const words = source.trim().split(/\s+/).filter(Boolean).length;
  const sections = (source.match(/^##\s+\d+\.\s+.+/gm) || []).length;
  const questions = (source.match(/^###\s+Question\s+\d+/gim) || []).length;
  const questionBlocks = source.split(/^###\s+Question\s+\d+[^\n]*\n/gim).slice(1);
  const answeredQuestions = questionBlocks.filter((block) => /\*\*Answer:?\*\*|(?:^|\n)\s*Answer:/i.test(block) && /\*\*Explanation:?\*\*|(?:^|\n)\s*Explanation:/i.test(block)).length;
  if (words >= blueprint.minimumWords && sections >= blueprint.minimumSections && questions >= blueprint.minimumQuestions && answeredQuestions >= blueprint.minimumQuestions) return [];
  return [{
    severity: "medium",
    where: "overall structure",
    problem: "The article is below its " + blueprint.scope + " " + blueprint.domain + " coverage standard: it needs at least " + blueprint.minimumWords + " meaningful words, " + blueprint.minimumSections + " substantive numbered sections and " + blueprint.minimumQuestions + " question headings and fully answered questions.",
    fix: "Expand using the subject blueprint: " + blueprint.requiredAreas.join("; ") + ". Add " + blueprint.questionRange + " useful questions with answers and explanations, without adding irrelevant headings or filler."
  }];
};

const imageLines = (text) => String(text || "").split(/\r?\n/).filter((line) => /^!\[[^\]]*\]\([^)]*\)\s*$/.test(line.trim()));

function missingImages(original, revised) {
  const output = new Set(imageLines(revised));
  return imageLines(original).filter((line) => !output.has(line));
}

function refinementPrompt(article, source, partIndex = 1, totalParts = 1) {
  const title = article.title || "Medical education article";
  const category = article.category || "Medical education";
  const blueprint = getArticleBlueprint(title, category);
  const partRule = totalParts > 1
    ? "This is part " + partIndex + " of " + totalParts + " of one larger article. Refine only the supplied part. Preserve its section order and headings. Do not create a new introduction, conclusion, quick revision or questions that belong in other parts. Return only this refined part."
    : "Return the complete revised article.";
  return [
    "You are Gemini acting as the senior medical/scientific editor of OmpathStudy. This is a substantive editorial and accuracy-refinement pass, not merely proofreading.",
    "Improve the actual article. Correct inaccurate, ambiguous, internally inconsistent or outdated statements; add missing context and explanations; expand thin sections; and make the article useful for clinical reasoning and examinations.",
    "Preserve every correct original fact, useful explanation, table, heading, clinical warning and image. Do not summarise or shorten the article. Do not remove correct content to make the result shorter.",
    "Use this subject-aware blueprint: " + formatArticleBlueprint(blueprint, { layout: true }),
    "Adapt the structure to the exact topic and its clinical context. For a disease, combine the disease essentials with the relevant discipline blueprint. Omit irrelevant sections rather than padding.",
    "Add the critical questions a medical student should be able to answer from this topic. Include concise exam-style questions with answers and explanations, including applied or clinical scenarios where appropriate. Do not ask questions about facts the article has not taught.",
    "Check every number, unit, threshold, drug, first-line recommendation, contraindication, named sign, score, investigation and management step. Use current accepted guidance. If a recommendation depends on local protocols or antimicrobial resistance, say so. Do not invent prevalence statistics, citations, guideline statements or drug doses. State uncertainty rather than guessing.",
    "Use British spelling, define specialist terms on first use, explain the rationale behind important decisions and avoid repetition or filler. Meet the blueprint minimum for meaningful words and numbered sections. Include " + blueprint.questionRange + " clearly labelled exam questions with answers and explanations; the number and depth must match the topic scope.",
    "Keep all original Markdown image lines and their URLs exactly unchanged and in sensible positions. Do not invent image URLs or claim clinician review.",
    partRule,
    "TITLE: " + title,
    "CATEGORY: " + category,
    "ARTICLE PART TO REFINE:",
    source
  ].join("\n\n");
}

function repairPrompt(article, source, issues, partIndex, totalParts) {
  return [
    "You are Gemini, the medical editor responsible for correcting this part of a published article. A separate verification pass identified the following substantive problems.",
    "Correct every listed issue, add the missing clinical/scientific context, and preserve all correct content, tables, headings and original image lines. Do not shorten, summarise, repeat other article sections or invent facts, references, statistics or drug doses.",
    "If a correction depends on local guidelines or susceptibility, qualify it rather than pretending there is one universal recommendation.",
    "Apply this subject-aware coverage plan while repairing: " + formatArticleBlueprint(getArticleBlueprint(article.title, article.category), { layout: true }),
    "This is part " + partIndex + " of " + totalParts + ". Return only this corrected part.",
    "ISSUES:",
    issues.map((x, i) => (i + 1) + ". [" + x.severity + "] " + x.where + ": " + x.problem + " | Required correction: " + x.fix).join("\n"),
    "TITLE: " + (article.title || "Medical education article"),
    "CATEGORY: " + (article.category || "Medical education"),
    "ARTICLE PART:",
    source,
    "Return only the complete corrected Markdown for this part."
  ].join("\n\n");
}

const fingerprint = (text) => { let h = 5381; for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0; return text.length + "-" + h.toString(36); };
const isQuota = (error) => Number(error?.status) === 429 || /quota|\b429\b/i.test(String(error?.message || error));
const countOf = (text) => ({
  questions: (text.match(/^\s*(?:#{1,4}\s*)?\**(?:Question|Q)?\s*\d{1,3}\s*[.):]?\**\s/gim) || []).length,
  options: (text.match(/^\s*[-*]?\s*\**\(?[A-Ea-e][.)]\**\s*\S/gm) || []).length,
});

/** The text laid out our way, and every reason it still may not replace the published one. */
export function finalLayout(article, original, text) {
  const about = { title: article?.title, kind: article?.content_kind || "", existing: true };
  const content = cleanNote(text, about);
  const reasons = [...refuseNote(content, about), ...noteFaults(content, about)];
  if (isBank(original)) {
    const before = countOf(original), after = countOf(content);
    if (after.questions < before.questions || after.options < before.options) reasons.push("questions or options are missing from the new text");
  }
  return { content, reasons };
}

/**
 * One short step of a review. A whole review is five to twenty AI calls, far longer than one web request may last, so the job used to be cut off,
 * start again from nothing and spend the same quota several times. Each call here does one step and hands back what to keep:
 * { state } when there is more to do, { state, quota: true } when the providers are used up, { review } when it is finished.
 */
export async function reviewStep(article, saved, env, { timeoutMs = 38000, width = 3, maxFailures = 4 } = {}) {
  const source = String(article?.content || "").trim(), mark = fingerprint(source), originals = chunkText(source, 5000);
  const at = () => new Date().toISOString();
  let state = saved?.mark === mark && Array.isArray(saved.parts) ? structuredClone(saved) : null;
  const held = (issues) => ({ review: { status: "held", content: null, model: state?.model || null, at: at(), issues } });
  if (!state) {
    if (!source) return held([{ severity: "high", where: "article", problem: "No article text was available to verify.", fix: "Retry after the article text is available." }]);
    if (source.length > 90000 || originals.length > 24) return held([{ severity: "medium", where: "article length", problem: "This article is too long for an automatic review.", fix: "Split the article into smaller, coherent notes." }]);
    state = { mark, stage: "refine", parts: originals.map((text) => ({ text, done: false })), failures: 0, model: null };
  }
  try {
    if (state.stage === "refine" || state.stage === "repair") {
      const repair = state.stage === "repair";
      const next = state.parts.map((part, index) => ({ part, index })).filter((x) => !x.part.done).slice(0, width);
      const results = await Promise.allSettled(next.map(async ({ part, index }) => {
        const prompt = repair ? repairPrompt(article, part.text, part.issues, index + 1, state.parts.length) : refinementPrompt(article, part.text, index + 1, state.parts.length);
        const result = await askGroqDraft(prompt, { env, plain: true, timeoutMs, maxTokens: repair ? 6000 : 4000, temperature: repair ? 0.1 : 0.2 });
        const text = String(result.text || "").trim();
        if (!text || text.length < Math.min(450, part.text.length * 0.7)) throw new Error("The writer returned an incomplete section.");
        if (missingImages(originals[index] || "", text).length) throw new Error("The writer left out a picture.");
        part.text = text; part.done = true; delete part.issues; state.model = result.model || state.model;
      }));
      // whatever did succeed is kept, even when a neighbour failed
      const failed = results.filter((r) => r.status === "rejected").map((r) => r.reason);
      if (state.parts.every((part) => part.done)) state.stage = repair ? "recheck" : "check";
      if (failed.length) throw failed.find(isQuota) || failed[0];
      state.failures = 0;
      return { state };
    }
    const text = state.parts.map((part) => part.text).join("\n\n");
    const coveragePlan = formatArticleBlueprint(getArticleBlueprint(article?.title, article?.category));
    const check = await checkContent({ title: article?.title || "Medical education article", kind: "published medical education article", text, env, timeoutMs: Math.min(timeoutMs, 30000), coveragePlan });
    const issues = [...(check.issues || []), ...thinnessIssues(text, article)];
    state.model = check.model || state.model;
    if (!issues.length) {
      const layout = finalLayout(article, source, text);
      if (layout.reasons.length) return held([{ severity: "high", where: "layout", problem: "The new text did not pass the layout check: " + layout.reasons.join(", ") + ".", fix: "Rewrite the note by hand." }]);
      return { review: { status: "passed", content: layout.content, model: state.model, at: at(), issues: [], resolvedIssues: state.found || [], changed: layout.content.trim() !== source } };
    }
    if (state.stage === "recheck") return held(issues.slice(0, 12));
    state.found = issues.slice(0, 12);
    const inside = (issue, part) => { const where = String(issue.where || "").toLowerCase(); return where.length >= 8 && part.text.toLowerCase().includes(where); };
    state.parts.forEach((part, index) => {
      const mine = issues.filter((issue) => inside(issue, part));
      // what belongs to no single section (missing coverage, overall structure) is given to the last one
      if (index === state.parts.length - 1) mine.push(...issues.filter((issue) => !state.parts.some((p) => inside(issue, p))));
      part.done = !mine.length;
      if (mine.length) part.issues = mine;
    });
    state.stage = "repair"; state.failures = 0;
    return { state };
  } catch (error) {
    if (isQuota(error)) return { state, quota: true, reason: "quota_exhausted" };
    state.failures = Number(state.failures || 0) + 1;
    if (state.failures >= maxFailures) throw error;
    return { state, hiccup: true, reason: String(error?.message || error).replace(/\s+/g, " ").slice(0, 160) };
  }
}

export async function verifyBlogContent(article, candidate, env, { allowRepair = true, timeoutMs = 22000 } = {}) {
  const original = String(article?.content || "");
  const source = String(candidate ?? original).trim();
  const blueprint = getArticleBlueprint(article?.title, article?.category);
  const coveragePlan = formatArticleBlueprint(blueprint);
  const at = () => new Date().toISOString();
  if (!source) return { status: "held", content: null, model: null, at: at(), issues: [{ severity: "high", where: "article", problem: "No article text was available to verify.", fix: "Retry after the article text is available." }] };
  if (source.length > 90000) return { status: "held", content: null, model: null, at: at(), issues: [{ severity: "medium", where: "article length", problem: "This article exceeds the safe multi-part refinement limit.", fix: "Split the article into smaller, coherent sections before reviewing." }] };

  // Gemini actively refines every Pro-requested or scheduled review. Long articles are divided at headings and refined in parallel.
  const parts = chunkText(source, 5000);
  if (parts.length > 16) return { status: "held", content: null, model: null, at: at(), issues: [{ severity: "medium", where: "article length", problem: "This article needs more than eight refinement sections in one background run.", fix: "Review the article in smaller access-triggered batches." }] };
  // Only a few sections run at once: free-tier providers refuse bursts, and a slow model needs room to finish each one.
  const pool = async (items, width, work) => {
    const out = new Array(items.length);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
      while (next < items.length) { const n = next++; out[n] = await work(items[n], n); }
    }));
    return out;
  };
  const refinedParts = await pool(parts, 5, async (part, index) => {
    const result = await askGroqDraft(refinementPrompt(article, part, index + 1, parts.length), {
      env, plain: true, timeoutMs, maxTokens: 4000, temperature: 0.2,
    });
    const refined = String(result.text || "").trim();
    if (!refined || refined.length < Math.min(450, part.length * 0.7)) {
      throw new Error("Gemini returned an incomplete article section.");
    }
    if (missingImages(part, refined).length) throw new Error("Gemini omitted an original embedded image.");
    return { text: refined, model: result.model };
  });
  let refined = refinedParts.map((part) => part.text).join("\n\n");
  if (missingImages(source, refined).length) {
    return { status: "held", content: null, model: refinedParts[0]?.model, at: at(), issues: [{ severity: "high", where: "embedded images", problem: "The refinement omitted one or more original embedded image lines.", fix: "Restore every original image line and URL exactly before saving." }] };
  }

  let review = await checkContent({ title: article.title || "Medical education article", kind: "published medical education article", text: refined, env, timeoutMs, coveragePlan });
  let issues = [...(review.issues || []), ...thinnessIssues(refined, article)];
  if (review.validated && issues.length === 0) {
    return { status: "passed", content: refined, model: review.model || refinedParts[0]?.model, at: at(), issues: [], resolvedIssues: [], changed: refined !== source };
  }
  if (!allowRepair) return { status: "held", content: null, model: review.model || refinedParts[0]?.model, at: at(), issues: issues.slice(0, 12) };

  const repairedParts = await Promise.all(refinedParts.map(async (part, index) => {
    const local = issues.filter((issue) => {
      if (issue.where === "overall structure") return index === refinedParts.length - 1;
      const where = String(issue.where || "").toLowerCase();
      return where.length >= 8 && part.text.toLowerCase().includes(where);
    });
    if (!local.length) return part.text;
    const result = await askGroqDraft(repairPrompt(article, part.text, local, index + 1, refinedParts.length), {
      env, plain: true, timeoutMs, maxTokens: 9000, temperature: 0.1,
    });
    const corrected = String(result.text || "").trim();
    if (!corrected || corrected.length < Math.min(450, part.text.length * 0.7) || missingImages(part.text, corrected).length) {
      throw new Error("Gemini returned an incomplete correction.");
    }
    return corrected;
  }));
  const corrected = repairedParts.join("\n\n");
  if (missingImages(source, corrected).length) {
    return { status: "held", content: null, model: review.model || refinedParts[0]?.model, at: at(), issues: issues.slice(0, 12) };
  }

  review = await checkContent({ title: article.title || "Medical education article", kind: "published medical education article", text: corrected, env, timeoutMs, coveragePlan });
  const remaining = [...(review.issues || []), ...thinnessIssues(corrected, article)];
  if (!review.validated || remaining.length) {
    return { status: "held", content: null, model: review.model || refinedParts[0]?.model, at: at(), issues: remaining.slice(0, 12) };
  }
  return { status: "passed", content: corrected, model: review.model || refinedParts[0]?.model, at: at(), issues: [], resolvedIssues: issues, changed: corrected !== source };
}
