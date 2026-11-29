import { askGeminiModel } from "../../supabase/functions/_shared/topicAi.js";
import { checkContent } from "../../supabase/functions/_shared/contentCheck.js";
import { kindOf } from "./blogPolishCore.js";

const thinnessIssues = (text) => {
  if (kindOf(text) !== "note") return [];
  const source = String(text);
  const words = source.trim().split(/\\s+/).filter(Boolean).length;
  const sections = (source.match(/^##\\s+\\d+\\.\\s+.+/gm) || []).length;
  const questions = (source.match(/^###\\s+Question\\s+\\d+/gim) || []).length;
  if (words >= 750 && sections >= 8 && questions >= 8) return [];
  return [{ severity: "medium", where: "overall structure", problem: "The article does not meet the comprehensive-note standard: it needs at least 750 words, eight substantive numbered sections and eight taught practice questions.", fix: "Expand with topic-specific mechanisms, classification, clinical or practical applications, investigations and interpretation, management, relevant pharmacology, complications, prognosis and follow-up; add eight answered practice questions where appropriate." }];
};

const imageLines = (text) => String(text || "").split(/\\r?\\n/).filter((line) => /^!\\[[^\\]]*\\]\\([^)]*\\)\\s*$/.test(line.trim()));

function missingImages(original, revised) {
  const output = new Set(imageLines(revised));
  return imageLines(original).filter((line) => !output.has(line));
}

function refinementPrompt(article, source) {
  const title = article.title || "Medical education article";
  const category = article.category || "Medical education";
  return [
    "You are Gemini acting as the senior medical/scientific editor of OmpathStudy. This is a substantive editorial and accuracy-refinement pass, not merely proofreading.",
    "Improve the actual article. Correct inaccurate, ambiguous, internally inconsistent or outdated statements; add missing context and explanations; expand thin sections; and make the article useful for clinical reasoning and examinations.",
    "Preserve every correct original fact, useful explanation, table, heading, clinical warning and image. Do not summarise or shorten the article. Do not remove correct content to make the result shorter.",
    "First infer the exact subject from its title and category. Adapt the structure to that subject. For diseases, cover definition, epidemiology, aetiology/risk factors, classification, normal physiology where relevant, pathophysiology, clinical features, history and examination, differential diagnosis, investigations with interpretation, diagnostic criteria, severity/staging, management rationale, pharmacology, contraindications, complications, prognosis, follow-up and prevention. Include special populations and low-resource considerations when relevant.",
    "For anatomy, physiology, pharmacology, pathology, microbiology, biochemistry and public health, use the corresponding discipline-specific essentials instead of forcing disease headings onto the topic.",
    "Add the critical questions a medical student should be able to answer from this topic. Include concise exam-style questions with answers and explanations, including applied or clinical scenarios where appropriate. Do not ask questions about facts the article has not taught.",
    "Check every number, unit, threshold, drug, first-line recommendation, contraindication, named sign, score, investigation and management step. Use current accepted guidance. If a recommendation depends on local protocols or antimicrobial resistance, say so. Do not invent prevalence statistics, citations, guideline statements or drug doses. State uncertainty rather than guessing.",
    "Use British spelling, define specialist terms on first use, explain the rationale behind important clinical decisions and avoid repetition or filler.",
    "Keep all original Markdown image lines and their URLs exactly unchanged and in sensible positions. Do not invent image URLs or claim clinician review.",
    "Return the complete revised article in Markdown only. No commentary or code fences.",
    "TITLE: " + title,
    "CATEGORY: " + category,
    "ARTICLE TO REFINE:",
    source
  ].join("\\n\\n");
}

export async function verifyBlogContent(article, candidate, env, { allowRepair = true, timeoutMs = 35000 } = {}) {
  const original = String(article?.content || "");
  const source = String(candidate ?? original).trim();
  const at = () => new Date().toISOString();
  if (!source) return { status: "held", content: null, model: null, at: at(), issues: [{ severity: "high", where: "article", problem: "No article text was available to verify.", fix: "Retry after the article text is available." }] };
  if (source.length > 24000) return { status: "held", content: null, model: null, at: at(), issues: [{ severity: "medium", where: "article length", problem: "This article exceeds the safe single-pass refinement limit.", fix: "Process this article in verified sections before saving changes." }] };

  // Gemini actively refines every access-triggered review. It is not restricted to correcting spelling or reacting to a separate reviewer's findings.
  const first = await askGeminiModel(refinementPrompt(article, source), { env, plain: true, timeoutMs, maxTokens: 11000, temperature: 0.2 });
  let refined = String(first.text || "").trim();
  if (!refined || refined.length < Math.min(500, source.length * 0.7)) {
    return { status: "held", content: null, model: first.model, at: at(), issues: [{ severity: "high", where: "refinement output", problem: "Gemini returned an incomplete or substantially shortened article.", fix: "Retry refinement without removing correct source material." }] };
  }
  const lostImages = missingImages(source, refined);
  if (lostImages.length) {
    return { status: "held", content: null, model: first.model, at: at(), issues: [{ severity: "high", where: "embedded images", problem: "The refinement omitted one or more original embedded image lines.", fix: "Restore every original image line and URL exactly before saving." }] };
  }

  let review = await checkContent({ title: article.title || "Medical education article", kind: "published medical education article", text: refined, env, timeoutMs });
  let issues = [...(review.issues || []), ...thinnessIssues(refined)];
  if (review.validated && issues.length === 0) {
    return { status: "passed", content: refined, model: review.model || first.model, at: at(), issues: [], changed: refined !== source };
  }
  if (!allowRepair) return { status: "held", content: null, model: review.model || first.model, at: at(), issues: issues.slice(0, 12) };

  const repairPrompt = [
    "You are Gemini, the medical editor responsible for correcting the article below. A separate verification pass identified the following substantive problems.",
    "Correct every real issue, add the missing clinical/scientific context, and preserve all correct content, tables and original image lines. Do not shorten, summarise or invent facts, references, statistics or drug doses.",
    "If a correction depends on local guidelines or susceptibility, qualify it rather than pretending there is one universal recommendation.",
    "ISSUES:",
    issues.map((x, i) => (i + 1) + ". [" + x.severity + "] " + x.where + ": " + x.problem + " | Required correction: " + x.fix).join("\\n"),
    "TITLE: " + (article.title || "Medical education article"),
    "CATEGORY: " + (article.category || "Medical education"),
    "ARTICLE:",
    refined,
    "Return only the complete corrected Markdown."
  ].join("\\n\\n");
  const second = await askGeminiModel(repairPrompt, { env, plain: true, timeoutMs: Math.max(timeoutMs, 45000), maxTokens: 11000, temperature: 0.1 });
  const corrected = String(second.text || "").trim();
  if (!corrected || corrected.length < Math.min(500, refined.length * 0.7) || missingImages(source, corrected).length) {
    return { status: "held", content: null, model: second.model || review.model || first.model, at: at(), issues: issues.slice(0, 12) };
  }

  review = await checkContent({ title: article.title || "Medical education article", kind: "published medical education article", text: corrected, env, timeoutMs });
  const remaining = [...(review.issues || []), ...thinnessIssues(corrected)];
  if (!review.validated || remaining.length) {
    return { status: "held", content: null, model: review.model || second.model || first.model, at: at(), issues: remaining.slice(0, 12) };
  }
  return { status: "passed", content: corrected, model: review.model || second.model || first.model, at: at(), issues: [], changed: corrected !== source };
}
