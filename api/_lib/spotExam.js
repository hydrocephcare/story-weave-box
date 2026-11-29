import { neon } from "@neondatabase/serverless";
import { randomBytes } from "node:crypto";
import { isNeonAdmin } from "./neonAdmin.js";
import { askModel, askGeminiModel } from "../../supabase/functions/_shared/topicAi.js";
import { balanceBank, placeNewQuestions } from "../../supabase/functions/_shared/mcqPositions.js";
import { supabaseAiEnv } from "./supabaseAiEnv.js";
import { extractSpotItems, isoWeekKey, selectSpotItems } from "./examUtils.js";

const send = (res, status, data) => res.status(status).json(data);
const parseBody = (body) => typeof body === "string" ? JSON.parse(body || "{}") : body || {};
const db = () => {
  const url = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured.");
  return neon(url);
};
const parseArray = (raw) => {
  const start = String(raw || "").indexOf("[");
  const end = String(raw || "").lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  try {
    const parsed = JSON.parse(String(raw).slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
};
const cleanOptions = (value) => Array.isArray(value) ? value.slice(0, 5).map((x) => String(x || "").trim()) : [];

function yearCategory(year) {
  if (year === 1) return "Year 1: Anatomy";
  if (year === 3) return "Year 3: Spot/Practical Examination";
  if (year === 4) return "Year 4: Radiology";
  return "Year 2: Anatomy";
}

async function generateBatch(items, offset, aiEnv) {
  const prompt = [
    "You are writing a rigorous medical practical spot examination from supplied, source-verified revision material.",
    "For each item create exactly ONE image-based single-best-answer MCQ with five plausible options A-E.",
    "The image is displayed to the candidate. Do not claim to see labels or structures that are not stated in the source caption, question or answer.",
    "Use the supplied question and answer as the factual ground truth. Convert multi-part prompts into one focused identification, interpretation or applied-anatomy question.",
    "Do not invent a label, diagnosis, structure, clinical finding or image feature. If the source does not support a defensible question, return status 'skip'.",
    "Make options parallel in grammar and similar in length. Do not use all/none of the above.",
    "Return ONLY a JSON array. Each item: {source_index: number, status: 'ok'|'skip', question: string, options: [five strings], correct_answer: zero-based integer, explanation: string}.",
    "Source items:\n" + items.map((item, index) => [
      "source_index: " + (offset + index),
      "discipline: " + item.discipline,
      "image caption: " + item.image_alt,
      "original spot question: " + item.question,
      "verified source answer: " + item.answer,
    ].join("\n")).join("\n\n"),
  ].join("\n\n");
  const response = await askModel(prompt, { env: aiEnv, timeoutMs: 60000, maxTokens: 7000, plain: true });
  const rows = parseArray(response?.text);
  const output = [];
  for (const row of rows) {
    const index = Number(row?.source_index) - offset;
    if (!Number.isInteger(index) || index < 0 || index >= items.length || row?.status === "skip") continue;
    const options = cleanOptions(row.options);
    const answer = Number(row.correct_answer);
    if (!row.question || options.length !== 5 || options.some((x) => !x) || !Number.isInteger(answer) || answer < 0 || answer > 4) continue;
    const source = items[index];
    output.push({
      question: String(row.question).trim(),
      options,
      correct_answer: answer,
      explanation: String(row.explanation || source.answer).trim(),
      image_url: source.image_url,
      image_alt: source.image_alt,
      discipline: source.discipline,
      source_title: source.source_title,
      source_article_id: source.source_article_id,
      source_question: source.question,
      source_answer: source.answer,
      section: source.discipline,
    });
  }
  return output;
}

async function independentlyReview(questions, aiEnv) {
  const kept = [];
  let dropped = 0;
  for (let i = 0; i < questions.length; i += 12) {
    const chunk = questions.slice(i, i + 12);
    const prompt = [
      "Act as an independent medical examiner. Review each image-based spot MCQ using only its written stem, caption and supplied source context.",
      "Choose the single best answer independently. Mark incomplete if essential information is missing; mark ambiguous if two options are defensible.",
      "Do not guess what an image shows beyond the caption and source context. Return ONLY JSON array [{i:0,your_answer:0,status:'ok'|'incomplete'|'ambiguous',options:['A','B','C','D','E'],explanation:'...'}].",
      chunk.map((q, k) => [
        "Question " + k + ": " + q.question,
        "Image caption: " + q.image_alt,
        q.options.map((option, j) => "ABCDE"[j] + ". " + option).join("\n"),
        "Source context: " + q.source_answer,
        "Proposed key: " + q.correct_answer,
      ].join("\n")).join("\n\n"),
    ].join("\n\n");
    let result = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await askGeminiModel(prompt, { env: aiEnv, timeoutMs: 45000, maxTokens: 5000 });
        result = parseArray(response?.text);
        if (result.length) break;
      } catch { result = []; }
    }
    if (!result.length) throw new Error("Independent Gemini review is unavailable; no spot exam was published.");
    chunk.forEach((question, index) => {
      const review = result.find((row) => Number(row?.i) === index);
      if (!review || review.status !== "ok" || Number(review.your_answer) !== question.correct_answer) {
        dropped++;
        return;
      }
      const options = cleanOptions(review.options);
      kept.push({
        ...question,
        options: options.length === 5 && options.every(Boolean) ? options : question.options,
        explanation: question.explanation || String(review.explanation || "").trim(),
      });
    });
  }
  return { kept, dropped };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return send(res, 405, { error: "POST only." });
  try {
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!(await isNeonAdmin(token))) return send(res, 403, { error: "Administrator access required." });
    const body = parseBody(req.body);
    const year = Number(body.year) || 1;
    if (!Number.isInteger(year) || year < 1 || year > 4) return send(res, 400, { error: "Spot exam generation supports Years 1–4." });
    const layout = body.layout === "sectioned" ? "sectioned" : "mixed";
    const aiEnv = supabaseAiEnv(req, { feature: "spot-exam-generation" });
    const sql = db();
    const articles = year === 1
      ? await sql.query(
          "SELECT id,title,category,content FROM public.articles WHERE published=true AND deleted_at IS NULL AND category = ANY($1::text[]) AND content LIKE '%![%' ORDER BY category,title",
          [["Year 1: Anatomy", "Year 1: Aponeurosis - Anatomy", "Year 1: Aponeurosis - Histology", "Year 1: Aponeurosis - Embryology"]],
        )
      : await sql.query(
          "SELECT id,title,category,content FROM public.articles WHERE published=true AND deleted_at IS NULL AND category LIKE $1 AND content LIKE '%![%' ORDER BY category,title",
          ["Year " + year + ":%"],
        );
    const sourceItems = articles.flatMap((article) => extractSpotItems(article.content, article));
    const maxQuestions = Math.max(8, Math.min(30, Number(body.questions) || 24));
    const selected = selectSpotItems(sourceItems, maxQuestions, layout, year + ":" + isoWeekKey());
    if (selected.length < 8) {
      return send(res, 422, {
        error: "There are not enough unique, answer-supported image spotters for this year yet.",
        year,
        source_images_found: sourceItems.length,
        eligible_images: selected.length,
      });
    }

    const generated = [];
    for (let i = 0; i < selected.length; i += 8) {
      const batch = await generateBatch(selected.slice(i, i + 8), i, aiEnv);
      generated.push(...batch);
    }
    const uniqueQuestions = [];
    const seenImages = new Set();
    for (const question of generated) {
      if (seenImages.has(question.image_url)) continue;
      seenImages.add(question.image_url);
      uniqueQuestions.push(question);
    }
    if (uniqueQuestions.length < 8) {
      return send(res, 422, { error: "Fewer than eight image questions could be generated from the source material.", generated: uniqueQuestions.length });
    }

    const review = await independentlyReview(uniqueQuestions, aiEnv);
    let questions = review.kept.map(({ source_answer, source_question, ...question }) => question);
    if (questions.length < 8) {
      return send(res, 422, { error: "Fewer than eight spot questions passed independent review; nothing was published.", generated: uniqueQuestions.length, rejected: review.dropped });
    }
    if (layout === "sectioned") questions.sort((a, b) => String(a.discipline).localeCompare(String(b.discipline)));
    questions = balanceBank(questions, { seed: "spot:" + year + ":" + isoWeekKey() }).questions;
    questions = placeNewQuestions(questions);

    const category = yearCategory(year);
    const unitLabel = year === 1 ? "Gross Anatomy, Histology & Embryology" : "Spot/Practical Examination";
    const title = "Year " + year + " " + unitLabel + " Spot Exam - " + new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) + "-" + randomBytes(4).toString("hex");
    const generationKey = "spot:" + year + ":" + isoWeekKey();
    const passwordRows = await sql.query("SELECT value FROM public.app_settings WHERE key='exam_password' LIMIT 1");
    const password = String(passwordRows[0]?.value || "");
    const unitRows = await sql.query(
      "SELECT u.id FROM public.units u JOIN public.academic_years ay ON ay.id=u.academic_year_id WHERE ay.year_number=$1 AND u.legacy_category=$2 LIMIT 1",
      [year, category],
    );
    const unitId = unitRows[0]?.id || null;
    const sourceIds = [...new Set(questions.map((q) => q.source_article_id).filter(Boolean))];
    const sourceImages = [...new Set(questions.map((q) => q.image_url))];
    const notes = JSON.stringify({
      type: "spot_exam",
      year,
      layout,
      disciplines: [...new Set(questions.map((q) => q.discipline))],
      source_article_ids: sourceIds,
      source_image_urls: sourceImages,
      independent_review: "Gemini passed",
      rejected_questions: review.dropped,
      generated_at: new Date().toISOString(),
    });

    const inserted = await sql.query(
      "INSERT INTO public.mcq_sets(title,slug,questions,published,original_notes,category,access_password,unit,exam_year,exam_type,unit_id,source_type,source_reference,generation_key,verification_status,contains_answer_key,answer_key_verified,requires_review,confidence_score) VALUES($1,$2,$3::jsonb,false,$4,$5,$6,$7,$8,'spot',$9,'ai_generated_spot',$10,$11,'reviewed',true,true,false,0.9) ON CONFLICT (generation_key) WHERE generation_key IS NOT NULL DO NOTHING RETURNING id,title",
      [title, slug, JSON.stringify(questions), notes, category, password, unitLabel, "Year " + year, unitId, JSON.stringify(sourceIds), generationKey],
    );
    if (!inserted[0]?.id) {
      return send(res, 409, { error: "A spot exam for this year has already been generated this week.", year, generation_key: generationKey });
    }
    try {
      await sql.query("UPDATE public.mcq_sets SET published=true,updated_at=now() WHERE id=$1", [inserted[0].id]);
    } catch (error) {
      await sql.query("DELETE FROM public.mcq_sets WHERE id=$1", [inserted[0].id]).catch(() => {});
      throw error;
    }
    return send(res, 200, {
      success: true,
      year,
      exam_id: inserted[0].id,
      title: inserted[0].title,
      question_count: questions.length,
      image_count: sourceImages.length,
      disciplines: [...new Set(questions.map((q) => q.discipline))],
      source_articles: sourceIds.length,
      rejected: review.dropped,
      layout,
    });
  } catch (error) {
    console.error("[spot-exam]", error instanceof Error ? error.message : String(error));
    return send(res, 500, { error: error instanceof Error ? error.message : "Spot exam generation failed." });
  }
}
