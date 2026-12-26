import { neon } from "@neondatabase/serverless";
import { isNeonAdmin, isTrustedExamWorkflow } from "./neonAdmin.js";
import { buildCurriculumIndex, canonicalYear4SpecialtyName, canonicalizeYear4Unit, resolveCurriculumUnit, rotateUnitsByYear } from "./examCurriculum.js";
import { extractArticleImageSources, parseSpotMcqs } from "./spotImageSources.js";
import { askGroqDraft, askGeminiReview } from "../../supabase/functions/_shared/topicAi.js";
import { checkContent } from "../../supabase/functions/_shared/contentCheck.js";
import { balanceBank, placeNewQuestions } from "../../supabase/functions/_shared/mcqPositions.js";
import { supabaseAiEnv } from "./supabaseAiEnv.js";
import { isoWeekKey, shuffleQuestions } from "./examUtils.js";

const send = (res, status, data) => res.status(status).json(data);
const randomHex = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (value) => value.toString(16).padStart(2, "0")).join("");
const parseBody = (body) => typeof body === "string" ? JSON.parse(body || "{}") : body || {};
const db = () => {
  const url = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured.");
  return neon(url);
};

async function generateText(prompt, maxTokens = 5000, aiEnv) {
  let result;
  for (let attempt = 0; ; attempt++) {
    try { result = await askGroqDraft(prompt, { env: aiEnv, timeoutMs: attempt ? 80000 : 60000, maxTokens, plain: true }); break; }
    // one slow answer must not cost a year its weekly paper; a spent quota will not recover in seconds
    catch (error) { if (attempt || Number(error?.status) === 429) throw error; }
  }
  if (!result?.text?.trim()) throw new Error("The AI writer returned an empty response.");
  return result.text;
}

function parseMcqs(raw) {
  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  try {
    const value = JSON.parse(raw.slice(start, end + 1));
    if (!Array.isArray(value)) return [];
    return value.filter((q) => q?.question && Array.isArray(q.options) && q.options.length === 5).map((q) => ({
      question: String(q.question).trim(),
      options: q.options.slice(0, 5).map((x) => String(x).trim()),
      correct_answer: Number.isInteger(q.correct_answer) ? Math.max(0, Math.min(4, q.correct_answer)) : 0,
      explanation: String(q.explanation || "").trim(),
      image_url: /^https?:\/\//i.test(String(q.image_url || "")) ? String(q.image_url).trim() : undefined,
      image_alt: String(q.image_alt || "").trim(),
      topic: String(q.topic || q.discipline || "General").trim().slice(0, 80),
    }));
  } catch { return []; }
}

function parseEssays(raw) {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return { saqs: [], laqs: [] };
  try {
    const data = JSON.parse(match[0]);
    const saqs = Array.isArray(data.saqs) ? data.saqs.filter((x) => x?.question && (x.model_answer || x.answer)).map((x) => ({
      question: String(x.question).trim(), answer: String(x.model_answer || x.answer).trim(), marks: 5,
    })) : [];
    const laqs = Array.isArray(data.laqs) ? data.laqs.filter((x) => x?.question && (x.model_answer || x.answer)).map((x) => ({
      question: String(x.question).trim(), answer: String(x.model_answer || x.answer).trim(), marks: 20,
    })) : [];
    return { saqs, laqs };
  } catch { return { saqs: [], laqs: [] }; }
}

async function reviewQuestions(questions, strict = true, aiEnv) {
  const kept = [], disputed = [];
  let dropped = 0, fixed = 0, reviewerUnavailable = false;
  for (let i = 0; i < questions.length; i += 15) {
    const chunk = questions.slice(i, i + 15);
    const prompt = [
      "You are an independent medical examiner. Check each MCQ against current medical knowledge.",
      "For every question determine your own single best answer, status (ok, incomplete, ambiguous), and rewrite options to similar length and grammar without changing their meaning or order.",
      "For image-spot questions, verify that the question, correct answer and all distractors match the exact image caption and its nearby source text. Reject any question whose picture and tested fact do not match.",
      "Reject placeholder choices such as A, B, C, D, E: choices must be full, meaningful anatomical, embryological, histological or clinical alternatives. If the question asks about a label in the picture, the choices must still name the actual structures.",
      "Do not preserve an incorrect answer key. If your answer differs from the supplied key or two answers could be correct, mark ambiguous.",
      "Return ONLY a JSON array: [{\"i\":0,\"your_answer\":0,\"status\":\"ok\",\"options\":[\"A\",\"B\",\"C\",\"D\",\"E\"],\"explanation\":\"...\"}].",
      chunk.map((q, k) => k + ". " + q.question + "\n" + q.options.map((o, n) => "ABCDE"[n] + ". " + o).join("\n") + "\nKey: " + q.correct_answer + "\nExplanation: " + q.explanation + (q.discipline ? "\nDiscipline: " + q.discipline : "") + (q.source_title ? "\nSource collection: " + q.source_title : "") + (q.source_caption ? "\nExact image caption: " + q.source_caption : "") + (q.source_context ? "\nExact nearby source evidence: " + q.source_context : "")).join("\n\n"),
    ].join("\n\n");
    let result = null;
    for (let attempt = 0; attempt < (strict ? 2 : 1); attempt++) {
      try {
        // Gemini independently checks every generated MCQ; never use the Groq drafter as reviewer.
        const answer = await askGeminiReview(prompt, { env: aiEnv, timeoutMs: 45000, maxTokens: 5000, temperature: 0.1 });
        const match = answer.text.match(/\[[\s\S]*\]/);
        result = match ? JSON.parse(match[0]) : null;
        if (Array.isArray(result)) break;
      } catch { result = null; }
    }
    if (!Array.isArray(result)) {
      if (strict) { dropped += chunk.length; reviewerUnavailable = true; }
      else kept.push(...chunk);
      continue;
    }
    chunk.forEach((q, k) => {
      const checked = result.find((x) => Number(x?.i) === k);
      if (!checked || checked.status === "incomplete") { dropped++; return; }
      const mismatch = Number(checked.your_answer) !== q.correct_answer || checked.status === "ambiguous";
      if (mismatch) {
        disputed.push({ index: i + k, question: q.question.slice(0, 120), supplied: q.correct_answer, reviewer: checked.your_answer });
        if (strict) { dropped++; return; }
      }
      const optionsOk = Array.isArray(checked.options) && checked.options.length === q.options.length && checked.options.every((x) => typeof x === "string" && x.trim());
      const explanation = q.explanation || String(checked.explanation || "").trim();
      if (explanation !== q.explanation) fixed++;
      kept.push({ ...q, options: optionsOk && !mismatch ? checked.options.map((x) => x.trim()) : q.options, explanation });
    });
  }
  return { kept, dropped, disputed, fixed, reviewerUnavailable };
}


async function generateSpotExams({ body, sql, aiEnv, res }) {
  const allowedYears = Array.isArray(body.years)
    ? body.years.map(Number).filter((year) => year >= 1 && year <= 6)
    : Number(body.year) >= 1 && Number(body.year) <= 6 ? [Number(body.year)] : [1, 2, 3, 4, 5, 6];
  const [curriculumRows, imageArticles, examPasswordRows] = await Promise.all([
    sql.query("SELECT u.id,u.name,u.slug,u.short_name,u.legacy_category,u.academic_year_id,ay.year_number FROM public.units u JOIN public.academic_years ay ON ay.id=u.academic_year_id WHERE u.published=true AND ay.published=true"),
    sql.query("SELECT a.id,a.title,a.category,a.unit,a.unit_id,a.featured_image,a.content,a.updated_at FROM public.articles a WHERE a.published=true AND a.deleted_at IS NULL AND ((a.unit_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.units u JOIN public.academic_years ay ON ay.id=u.academic_year_id WHERE u.id=a.unit_id AND ay.year_number = ANY(string_to_array($1, ',')::int[]))) OR a.category ~ $2) AND (coalesce(a.featured_image,'')<>'' OR position('![' in coalesce(a.content,''))>0 OR position('<img' in lower(coalesce(a.content,'')))>0) ORDER BY a.updated_at DESC LIMIT 1600", [allowedYears.join(","), "^Year (" + allowedYears.join("|") + "):"]),
    sql.query("SELECT value FROM public.app_settings WHERE key='exam_password' LIMIT 1"),
  ]);
  const curriculum = buildCurriculumIndex(curriculumRows);
  const year3SpotUnit = curriculum.byYearAndName.get("3:spot practical examination");
  const groups = new Map();
  const skipped = [];
  const yearImageCounts = new Map(allowedYears.map((year) => [year, 0]));
  const year4SpecialtyKeys = [
    "internal medicine", "general surgery", "pediatrics and child health",
    "obstetrics and gynaecology", "mental health psychiatry",
  ];
  const year4CanonicalUnits = new Map(year4SpecialtyKeys
    .map((key) => [key, curriculum.byYearAndName.get("4:" + key)])
    .filter(([, unit]) => Boolean(unit)));
  const year1Units = new Set([
    "Anatomy", "Gross Anatomy Head and Neck", "Embryology", "Aponeurosis - Anatomy", "Aponeurosis - Histology", "Aponeurosis - Embryology",
  ]);

  for (const article of imageArticles) {
    const sourceUnit = resolveCurriculumUnit(article, curriculum);
    if (!sourceUnit || !allowedYears.includes(sourceUnit.yearNumber)) continue;
    let targetUnit = sourceUnit;
    if (sourceUnit.yearNumber === 3) {
      if (!year3SpotUnit) continue;
      targetUnit = year3SpotUnit;
    } else if (sourceUnit.yearNumber === 1 && !year1Units.has(sourceUnit.name)) {
      continue;
    } else if (sourceUnit.yearNumber === 4) {
      const canonicalName = canonicalYear4SpecialtyName(sourceUnit.name);
      targetUnit = canonicalizeYear4Unit(sourceUnit, curriculum);
      if (!canonicalName || !targetUnit) continue;
    }
    const sources = extractArticleImageSources(article);
    if (!sources.length) continue;
    if (!groups.has(targetUnit.id)) groups.set(targetUnit.id, { unit: targetUnit, sources: [], articleIds: new Set(), seen: new Set() });
    const group = groups.get(targetUnit.id);
    group.articleIds.add(String(article.id));
    for (const source of sources) {
      if (group.seen.has(source.image_url)) continue;
      group.seen.add(source.image_url);
      group.sources.push(source);
      yearImageCounts.set(sourceUnit.yearNumber, (yearImageCounts.get(sourceUnit.yearNumber) || 0) + 1);
    }
  }

  const minImages = 5;
  const expectedUnits = curriculumRows.filter((row) => {
    const year = Number(row.year_number);
    if (!allowedYears.includes(year)) return false;
    if (year === 1) return year1Units.has(String(row.name));
    if (year === 3) return String(row.name) === "Spot/Practical Examination";
    if (year === 4) return [...year4CanonicalUnits.values()].some((unit) => unit.id === String(row.id));
    return year === 2;
  });
  const unitStatus = expectedUnits.map((row) => {
    const count = groups.get(String(row.id))?.sources.length || 0;
    return {
      year: Number(row.year_number), unit: String(row.name), unit_id: String(row.id),
      image_sources: count, ready: count >= minImages,
      reason: count >= minImages ? undefined : count === 0 ? "No reusable images indexed." : "Fewer than five distinct images are available.",
    };
  });
  const yearStatus = allowedYears.map((year) => {
    const yearUnits = unitStatus.filter((unit) => unit.year === year);
    return {
      year,
      image_sources: yearImageCounts.get(year) || 0,
      ready: yearUnits.some((unit) => unit.ready),
      reason: yearUnits.some((unit) => unit.ready) ? undefined
        : yearUnits.length && yearUnits.every((unit) => unit.image_sources === 0)
          ? "No reusable published image sources are currently indexed for this year."
          : "No unit currently meets the minimum image coverage.",
    };
  });
  const candidates = [...groups.values()].filter((group) => group.sources.length >= minImages);
  const requestedUnitId = String(body.unitId || "").trim();
  const filtered = candidates.filter((group) => !requestedUnitId || group.unit.id === requestedUnitId);
  const history = await sql.query(
    "SELECT unit_id,category,created_at,questions FROM public.mcq_sets WHERE published=true AND deleted_at IS NULL AND category LIKE 'Spot Exam:%' AND created_at > now()-interval '180 days' ORDER BY created_at DESC LIMIT 1500",
  );
  const lastExam = new Map();
  const madeThisWeek = new Map();
  const lastImageUsed = new Map();
  const weekAgo = Date.now() - 7 * 86_400_000;
  for (const row of history) {
    const unit = resolveCurriculumUnit(row, curriculum);
    if (!unit) continue;
    const at = Date.parse(row.created_at || "");
    if (!Number.isFinite(at)) continue;
    if (!lastExam.has(unit.id)) lastExam.set(unit.id, at);
    if (at > weekAgo) madeThisWeek.set(unit.yearNumber, (madeThisWeek.get(unit.yearNumber) || 0) + 1);
    const priorQuestions = Array.isArray(row.questions) ? row.questions : [];
    if (!lastImageUsed.has(unit.id)) lastImageUsed.set(unit.id, new Map());
    const imageMap = lastImageUsed.get(unit.id);
    for (const question of priorQuestions) {
      const imageUrl = String(question?.image_url || "").trim();
      if (imageUrl && !imageMap.has(imageUrl)) imageMap.set(imageUrl, at);
    }
  }
  const force = body.force === true;
  const due = filtered.filter((group) => force || (lastExam.get(group.unit.id) || 0) < weekAgo);
  const maxUnits = Math.max(1, Math.min(8, Number(body.units) || 1));
  const score = (group) => {
    const last = lastExam.get(group.unit.id) || 0;
    const waitedDays = Math.min(400, (Date.now() - last) / 86_400_000);
    return waitedDays + Math.min(group.sources.length, 80) / 8;
  };
  let chosen;
  if (allowedYears.length === 1 && allowedYears[0] === 1 && !requestedUnitId && maxUnits >= 3) {
    const byDiscipline = new Map();
    for (const group of [...due].sort((a, b) => score(b) - score(a))) {
      const name = group.unit.name.toLowerCase();
      const discipline = name.includes("histolog") ? "Histology"
        : name.includes("embryolog") ? "Embryology" : "Gross Anatomy";
      if (!byDiscipline.has(discipline)) byDiscipline.set(discipline, group);
    }
    const priority = ["Gross Anatomy", "Histology", "Embryology"];
    const first = priority.map((name) => byDiscipline.get(name)).filter(Boolean).slice(0, maxUnits);
    const remaining = due.filter((group) => !first.includes(group));
    chosen = first.concat(rotateUnitsByYear(remaining, maxUnits - first.length, madeThisWeek, score));
  } else {
    chosen = rotateUnitsByYear(due, maxUnits, madeThisWeek, score);
  }
  if (body.dryRun === true) return send(res, 200, {
    success: true, type: "spot", year_status: yearStatus, unit_status: unitStatus,
    eligible_units: chosen.map((group) => ({
      year: group.unit.yearNumber, unit: group.unit.name, unit_id: group.unit.id,
      image_sources: group.sources.length,
    })),
    eligible_unit_ids: chosen.map((group) => group.unit.id),
  });
  if (!chosen.length) {
    return send(res, 200, {
      success: true, type: "spot", unit_count: 0, exams: [], eligible_unit_ids: [],
      skipped: ["No image spot papers were generated. Missing or insufficient images are not replaced with invented media."],
      year_status: yearStatus, unit_status: unitStatus,
    });
  }

  const password = String(examPasswordRows[0]?.value || "");
  const created = [];
  for (const group of chosen) {
    const byArticle = new Map();
    const imageHistory = lastImageUsed.get(group.unit.id) || new Map();
    const rotatedSources = [...group.sources].sort((a, b) => {
      const aLast = imageHistory.get(a.image_url) || 0;
      const bLast = imageHistory.get(b.image_url) || 0;
      if (aLast !== bLast) return aLast - bLast;
      return String(a.article_title).localeCompare(String(b.article_title)) || String(a.image_url).localeCompare(String(b.image_url));
    });
    for (const source of rotatedSources) {
      const key = source.article_id || source.article_title;
      if (!byArticle.has(key)) byArticle.set(key, []);
      byArticle.get(key).push(source);
    }
    const sources = [];
    const queues = [...byArticle.values()];
    while (sources.length < 20 && queues.some((queue) => queue.length)) {
      for (const queue of queues) {
        if (sources.length >= 20) break;
        if (queue.length) sources.push(queue.shift());
      }
    }
    const sourceText = sources.map((source, index) =>
      "IMAGE " + index + "\nArticle: " + source.article_title
      + "\nImage caption/alt: " + source.image_alt
      + "\nNearby source text: " + source.context
    ).join("\n\n");
    const prompt = [
      "Create one medical image-spot MCQ for every supplied image, for a Year " + group.unit.yearNumber + " MBChB practical examination.",
      "The image itself will be displayed to the student. Use its supplied caption and nearby article text as the evidence for the answer.",
      "Ask the candidate to identify a visible structure, histological tissue, embryological finding, organism, pathology, radiograph, clinical sign or procedure only when supported by the supplied caption/context.",
      "Do not copy the image caption or reveal the target diagnosis/structure in the question stem; the image is displayed separately and the caption is private source evidence only.",
      "If the source does not support visual identification, ask a clinically relevant interpretation question grounded in that exact image's own section instead. If the image-specific section has no answer evidence, skip that image; do not borrow an answer from a neighbouring image or another question.",
      "Never invent a label or claim to have visually inspected the image. Never use A/B/C/D/E as the answer choices; those letters are only the interface labels. Every choice must be a complete, meaningful alternative.",
      "Each item must have exactly five plausible options, one defensible best answer, and a concise explanation.",
      "Return ONLY a JSON array with objects: image_index (zero-based), question, options (five strings), correct_answer (zero-based integer), explanation.",
      "Use each image_index exactly once and cover all supplied images.",
      sourceText,
    ].join("\n\n");
    let questions = [];
    try {
      questions = parseSpotMcqs(await generateText(prompt, 6500, aiEnv), sources);
    } catch (error) {
      skipped.push(group.unit.name + ": " + (error instanceof Error ? error.message : String(error)));
      continue;
    }
    const minimum = Math.min(8, sources.length);
    if (questions.length < minimum) {
      skipped.push(group.unit.name + ": only " + questions.length + " usable image questions were generated.");
      continue;
    }
    const review = await reviewQuestions(questions, true, aiEnv);
    if (review.reviewerUnavailable) {
      skipped.push(group.unit.name + ": independent Gemini review is temporarily unavailable.");
      continue;
    }
    questions = placeNewQuestions(balanceBank(review.kept, { seed: group.unit.id + isoWeekKey() }).questions)
      .map(({ source_caption, source_context, ...question }) => question);
    const layout = body.layout === "sectioned" ? "sectioned" : "mixed";
    if (layout === "sectioned") {
      questions.sort((a, b) => String(a.discipline || "").localeCompare(String(b.discipline || "")) || String(a.section || "").localeCompare(String(b.section || "")));
    } else {
      questions = shuffleQuestions(questions, group.unit.id + ":" + isoWeekKey());
    }
    if (questions.length < minimum) {
      skipped.push(group.unit.name + ": only " + questions.length + " image questions passed independent review.");
      continue;
    }

    const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const title = "Year " + group.unit.yearNumber + ": " + group.unit.name + " Image Spot Exam - " + date;
    const category = "Spot Exam: Year " + group.unit.yearNumber + ": " + group.unit.name;
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 65) + "-" + randomHex();
    let generationKey = "spot:" + isoWeekKey() + ":" + group.unit.id;
    if (force) generationKey += ":manual:" + randomHex();
    const sourceArticleIds = [...group.articleIds];
    const sourceImageUrls = [...new Set(questions.map((question) => question.image_url).filter(Boolean))];
    const originalNotes = JSON.stringify({
      type: "image_spot_exam", unit_id: group.unit.id, unit: group.unit.name,
      academic_year_id: group.unit.academicYearId, academic_year: group.unit.yearNumber,
      image_count: questions.length, source_image_count: sources.length,
      source_article_ids: sourceArticleIds, source_image_urls: sourceImageUrls, layout,
      review: "Groq draft, Gemini independent review passed", generated_at: new Date().toISOString(),
    });
    let examId = null;
    try {
      if (body.replaceExamId) {
        const replaced = await sql.query(
          "UPDATE public.mcq_sets SET title=$3,slug=$4,questions=$5::jsonb,original_notes=$6,source_reference=$7,verification_status='reviewed',contains_answer_key=true,answer_key_verified=true,requires_review=false,confidence_score=NULL,updated_at=now() WHERE id=$1 AND unit_id=$2 AND published=true AND category LIKE 'Spot Exam:%' RETURNING id,title",
          [String(body.replaceExamId), group.unit.id, title, slug, JSON.stringify(questions), originalNotes, sourceArticleIds[0] || null],
        );
        examId = replaced[0]?.id;
        if (!examId) { skipped.push(group.unit.name + ": the requested published spot exam could not be found for this unit; no existing exam was changed."); continue; }
        created.push({
          year: group.unit.yearNumber, unit: group.unit.name, unit_id: group.unit.id,
          academic_year_id: group.unit.academicYearId, exam_id: examId,
          title: replaced[0].title, image_count: questions.length, layout, replaced: true,
          disciplines: [...new Set(questions.map((question) => question.discipline).filter(Boolean))],
        });
        continue;
      }
      const inserted = await sql.query(
        "INSERT INTO public.mcq_sets(title,slug,questions,published,original_notes,category,access_password,unit_id,unit,exam_year,exam_type,source_type,source_reference,generation_key,verification_status,contains_answer_key,answer_key_verified,requires_review,confidence_score) VALUES($1,$2,$3::jsonb,false,$4,$5,$6,$7,$8,$9,'spot','ai_generated_spot',$10,$11,'reviewed',true,true,false,NULL) ON CONFLICT (generation_key) WHERE generation_key IS NOT NULL DO NOTHING RETURNING id,title",
        [title, slug, JSON.stringify(questions), originalNotes, category, password, group.unit.id, group.unit.name, String(group.unit.yearNumber), sourceArticleIds[0] || null, generationKey],
      );
      examId = inserted[0]?.id;
      if (!examId) { skipped.push(group.unit.name + ": a spot paper already exists for this unit this week."); continue; }
      await sql.query("UPDATE public.mcq_sets SET published=true,updated_at=now() WHERE id=$1", [examId]);
      created.push({
        year: group.unit.yearNumber, unit: group.unit.name, unit_id: group.unit.id,
        academic_year_id: group.unit.academicYearId, exam_id: examId,
        title: inserted[0].title, image_count: questions.length, layout,
        disciplines: [...new Set(questions.map((question) => question.discipline).filter(Boolean))],
      });
    } catch (error) {
      if (examId) await sql.query("DELETE FROM public.mcq_sets WHERE id=$1", [examId]).catch(() => {});
      skipped.push(group.unit.name + ": " + (error instanceof Error ? error.message : String(error)));
    }
  }

  return send(res, 200, {
    success: true, type: "spot", unit_count: created.length, exams: created, skipped,
    year_status: yearStatus,
    unit_status: unitStatus,
  });
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return send(res, 405, { error: "POST only." });
  try {
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const workflowToken = String(req.headers["x-github-oidc"] || "");
    const trustedWorkflow = await isTrustedExamWorkflow(workflowToken);
    if (!trustedWorkflow && !(await isNeonAdmin(token))) return send(res, 403, { error: "Administrator access required." });
    const body = parseBody(req.body);
    const aiEnv = supabaseAiEnv(req, { workflow: trustedWorkflow });
    const sql = db();

    if (body.type === "spot") return await generateSpotExams({ body, sql, aiEnv, res });

    if (body.review) {
      const [sets, logs] = await Promise.all([
        sql.query("SELECT id,title,category FROM public.mcq_sets WHERE published=true AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1000"),
        sql.query("SELECT set_id FROM public.mcq_review_log"),
      ]);
      const checkedIds = new Set(logs.map((x) => String(x.set_id)));
      const pending = sets.filter((x) => !checkedIds.has(String(x.id)));
      const target = pending.find((x) => /^Weekly Exam/i.test(x.category || "")) || pending[0];
      if (!target) return send(res, 200, { success: true, done: true });
      const rows = await sql.query("SELECT questions FROM public.mcq_sets WHERE id=$1 LIMIT 1", [target.id]);
      const before = Array.isArray(rows[0]?.questions) ? rows[0].questions : [];
      const weekly = /^Weekly Exam/i.test(target.category || "");
      const review = await reviewQuestions(before, weekly, aiEnv);
      if (review.reviewerUnavailable) return send(res, 503, { error: "The independent Gemini reviewer is unavailable. The question bank was not marked as reviewed; try again later." });
      const balanced = balanceBank(review.kept, { seed: String(target.id) }).questions;
      const changed = review.dropped > 0 || review.fixed > 0 || balanced.length !== before.length
        || balanced.some((q, i) => JSON.stringify(q.options) !== JSON.stringify(before[i]?.options));
      if (balanced.length >= Math.max(8, Math.floor(before.length * 0.6)) && changed) {
        await sql.query("UPDATE public.mcq_sets SET questions=$2::jsonb,updated_at=now() WHERE id=$1", [target.id, JSON.stringify(balanced)]);
      }
      await sql.query(
        "INSERT INTO public.mcq_review_log(set_id,checked,dropped,disputed) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(set_id) DO UPDATE SET checked=EXCLUDED.checked,dropped=EXCLUDED.dropped,disputed=EXCLUDED.disputed,reviewed_at=now()",
        [target.id, before.length, review.dropped, JSON.stringify(review.disputed)],
      );
      return send(res, 200, { success: true, title: target.title, before: before.length, kept: balanced.length, dropped: review.dropped, disputed: review.disputed.length, fixed: review.fixed, remaining: pending.length - 1 });
    }

    const [curriculumRows, articles, banks, examPasswordRows] = await Promise.all([
      sql.query("SELECT u.id,u.name,u.slug,u.short_name,u.legacy_category,u.academic_year_id,ay.year_number FROM public.units u JOIN public.academic_years ay ON ay.id=u.academic_year_id WHERE u.published=true AND ay.published=true"),
      sql.query("SELECT id,title,category,unit,unit_id,updated_at FROM public.articles WHERE published=true AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 5000"),
      sql.query("SELECT id,title,category,unit,unit_id,exam_year,created_at FROM public.mcq_sets WHERE published=true AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 5000"),
      sql.query("SELECT value FROM public.app_settings WHERE key='exam_password' LIMIT 1"),
    ]);
    const curriculum = buildCurriculumIndex(curriculumRows);
    const groups = new Map();
    let unresolvedSources = 0;
    const add = (item, type) => {
      const unit = resolveCurriculumUnit(item, curriculum);
      if (!unit) { unresolvedSources++; return; }
      if (!groups.has(unit.id)) groups.set(unit.id, { unit, articles: [], banks: [] });
      groups.get(unit.id)[type].push(item);
    };
    articles.forEach((x) => add(x, "articles"));
    banks.forEach((x) => {
      if (!/^Weekly Exam/i.test(String(x.category || ""))) add(x, "banks");
    });

    const requestedYear = Number(body.year) || 0;
    const requestedUnitId = String(body.unitId || "").trim();
    const requestedUnit = String(body.unit || "").trim().toLowerCase();
    const allowedYears = Array.isArray(body.years)
      ? body.years.map(Number).filter((year) => year >= 1 && year <= 6)
      : requestedYear >= 1 && requestedYear <= 6 ? [requestedYear] : [1, 2, 3, 4, 5, 6];
    const force = body.force === true;
    const layout = body.layout === "sectioned" ? "sectioned" : "mixed";
    const maxUnits = Math.max(1, Math.min(8, Number(body.units) || 4));
    const candidates = [...groups.values()].filter((group) => {
      // Earlier years have a broad source library. For newly onboarded senior
      // years, require both a reviewed study article and its independently
      // reviewed MCQ bank rather than making those years permanently ineligible.
      const enoughSources = group.unit.yearNumber >= 5
        ? group.articles.length >= 1 && group.banks.length >= 1
        : group.articles.length + group.banks.length >= 3;
      return enoughSources
        && allowedYears.includes(group.unit.yearNumber)
        && (!requestedUnitId || group.unit.id === requestedUnitId)
        && (!requestedUnit || group.unit.name.toLowerCase().includes(requestedUnit));
    });

    const examHistory = await sql.query(
      "SELECT unit_id,category,created_at FROM public.mcq_sets WHERE published=true AND deleted_at IS NULL AND category LIKE 'Weekly Exam:%' ORDER BY created_at DESC LIMIT 3000",
    );
    const lastExam = new Map();
    const madeThisWeek = new Map();
    const weekAgo = Date.now() - 7 * 86_400_000;
    for (const row of examHistory) {
      const unit = resolveCurriculumUnit(row, curriculum);
      if (!unit) continue;
      const at = Date.parse(row.created_at || "");
      if (!Number.isFinite(at)) continue;
      if (!lastExam.has(unit.id)) lastExam.set(unit.id, at);
      if (at > weekAgo) madeThisWeek.set(unit.yearNumber, (madeThisWeek.get(unit.yearNumber) || 0) + 1);
    }
    const alreadyCovered = candidates.filter((group) => (lastExam.get(group.unit.id) || 0) >= weekAgo)
      .map((group) => ({ year: group.unit.yearNumber, unit: group.unit.name, unit_id: group.unit.id }));
    const due = candidates.filter((group) => force || (lastExam.get(group.unit.id) || 0) < weekAgo);
    const score = (group) => {
      const material = group.articles.length + group.banks.length;
      const last = lastExam.get(group.unit.id) || 0;
      const waitedDays = Math.min(400, (Date.now() - last) / 86_400_000);
      const recentlyUpdated = group.articles.filter((x) => x.updated_at && Date.parse(x.updated_at) > weekAgo).length;
      return waitedDays + Math.min(material, 60) / 6 + Math.min(recentlyUpdated, 10) * 3;
    };
    const chosen = rotateUnitsByYear(due, maxUnits, madeThisWeek, score);
    if (body.dryRun === true) return send(res, 200, {
      success: true, dry_run: true, unit_count: 0, exams: [],
      eligible_units: chosen.map((group) => ({
        year: group.unit.yearNumber, unit: group.unit.name, unit_id: group.unit.id,
        articles: group.articles.length, mcq_banks: group.banks.length,
      })),
      already_covered: alreadyCovered,
      eligible_unit_ids: chosen.map((group) => group.unit.id),
      unresolved_source_count: unresolvedSources,
    });
    if (!chosen.length) return send(res, 200, {
      success: true, unit_count: 0, exams: [],
      skipped: ["No new eligible units are due; check already_covered for a current weekly paper."],
      already_covered: alreadyCovered,
      unresolved_source_count: unresolvedSources,
    });

    const password = String(examPasswordRows[0]?.value || "");
    const created = [], skipped = [];
    for (const group of chosen) {
      const unit = group.unit.name;
      const [unitArticles, unitBanks] = await Promise.all([
        sql.query("SELECT title,content FROM public.articles WHERE id = ANY($1::uuid[]) ORDER BY updated_at DESC LIMIT 25", [group.articles.map((x) => x.id)]),
        sql.query("SELECT title,questions FROM public.mcq_sets WHERE id = ANY($1::uuid[]) ORDER BY created_at DESC LIMIT 10", [group.banks.map((x) => x.id)]),
      ]);
      const articleContext = unitArticles.map((x) => "[Article] " + x.title + ": " + String(x.content || "").slice(0, 700));
      const mcqContext = unitBanks.flatMap((x) => (Array.isArray(x.questions) ? x.questions.slice(0, 8) : []).map((q) => "[MCQ] " + String(q?.question || "")));
      const previousSets = await sql.query("SELECT questions FROM public.mcq_sets WHERE category=$1 AND published=true AND deleted_at IS NULL AND created_at > now()-interval '90 days' ORDER BY created_at DESC LIMIT 3", ["Weekly Exam: Year " + group.unit.yearNumber + ": " + unit]);
      const recentStems = previousSets.flatMap((row) => Array.isArray(row.questions) ? row.questions.map((q) => String(q?.question || "").slice(0, 180)) : []).filter(Boolean).slice(0, 60);
      const context = articleContext.concat(mcqContext).join("\n");
      if (context.length < 300) { skipped.push(unit + ": insufficient source content."); continue; }

      const prompt = [
        "Create exactly 30 challenging medical MCQs for a weekly exam in " + unit + ".",
        "At least 20 must be short clinical or applied scenarios requiring two-step reasoning.",
        "Avoid simple recall. Use exactly five plausible options A-E, with similar grammar and length.",
        "Do not use all/none of the above. Vary the correct answer position and do not repeat the same tested fact.",
        "Avoid repeating these recently examined stems or tested facts: " + recentStems.join(" | "),
        "Each explanation must be one concise sentence of no more than 25 words.",
        "Return ONLY a valid JSON array with objects: question, topic (short section label), options (five strings), correct_answer (zero-based integer), explanation.",
        "Use the following source material as the syllabus context:\n" + context,
      ].join("\n\n");
      let questions = [];
      try { questions = parseMcqs(await generateText(prompt, 6000, aiEnv)); }
      catch (error) { skipped.push(unit + ": " + (error instanceof Error ? error.message : String(error))); continue; }
      if (questions.length < 20) { skipped.push(unit + ": only " + questions.length + " usable MCQs generated."); continue; }

      const review = await reviewQuestions(questions, true, aiEnv);
      if (review.reviewerUnavailable) { skipped.push(unit + ": independent Gemini review is temporarily unavailable."); continue; }
      questions = balanceBank(review.kept, { seed: unit + ":" + isoWeekKey() }).questions;
      if (questions.length < 20) { skipped.push(unit + ": only " + questions.length + " MCQs passed independent review."); continue; }
      questions = placeNewQuestions(questions.slice(0, 30)).map((question) => ({
        ...question,
        discipline: question.topic || unit,
        section: question.topic || unit,
        exam_year: "Year " + group.unit.yearNumber,
        exam_type: "weekly",
      }));
      if (layout === "sectioned") {
        questions.sort((a, b) => String(a.topic || "").localeCompare(String(b.topic || "")));
      } else {
        questions = shuffleQuestions(questions, group.unit.id + ":" + isoWeekKey());
      }

      const essayPrompt = [
        "Create a written medical exam for " + unit + ".",
        "Return ONLY JSON with keys saqs and laqs.",
        "Create exactly four SAQs with five marks each and one LAQ with twenty marks.",
        "Questions must require application, reasoning, comparison or justified clinical decisions, not simple recall.",
        "Each answer must be structured, proportionate to marks, clinically accurate and concise.",
        "Use the selected unit's published source material as the syllabus boundary.\n" + context.slice(0, 14000),
        'Schema: {"saqs":[{"question":"...","model_answer":"..."}],"laqs":[{"question":"...","model_answer":"..."}]}',
      ].join("\n");
      let essays = { saqs: [], laqs: [] };
      try { essays = parseEssays(await generateText(essayPrompt, 4500, aiEnv)); }
      catch (error) { skipped.push(unit + ": " + (error instanceof Error ? error.message : String(error))); continue; }
      if (essays.saqs.length < 4 || essays.laqs.length < 1) { skipped.push(unit + ": written paper did not pass format validation."); continue; }
      let essayReview;
      try {
        essayReview = await checkContent({ title: unit + " weekly SAQ/LAQ paper", kind: "medical written examination questions and model answers", text: JSON.stringify(essays), env: aiEnv, timeoutMs: 45000 });
      } catch {
        skipped.push(unit + ": independent Gemini review of the written paper is unavailable; nothing was published.");
        continue;
      }
      if (!essayReview.validated) {
        skipped.push(unit + ": written paper did not pass independent Gemini clinical review.");
        continue;
      }

      const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      const title = "Weekly Year " + group.unit.yearNumber + ": " + unit + " Exam - " + date;
      const category = "Weekly Exam: Year " + group.unit.yearNumber + ": " + unit;
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 65) + "-" + randomHex();
      let generationKey = "weekly:" + isoWeekKey() + ":" + group.unit.id;
      if (force) generationKey += ":manual:" + randomHex();
      const sourceArticleIds = group.articles.map((x) => x.id);
      const sourceMcqIds = group.banks.map((x) => x.id);
      let mcqId = null, essayId = null;
      try {
        const mcq = await sql.query(
          "INSERT INTO public.mcq_sets(title,slug,questions,published,original_notes,category,access_password,unit_id,unit,exam_year,exam_type,source_type,source_reference,generation_key,verification_status,contains_answer_key,answer_key_verified,requires_review,confidence_score) VALUES($1,$2,$3::jsonb,false,$4,$5,$6,$7,$8,$9,'weekly','ai_generated_weekly',$10,$11,'reviewed',true,true,false,NULL) ON CONFLICT (generation_key) WHERE generation_key IS NOT NULL DO NOTHING RETURNING id,title",
          [title + " (Section A: MCQs)", slug, JSON.stringify(questions), JSON.stringify({
            type: "weekly_exam", unit, unit_id: group.unit.id, layout, generation_key: generationKey,
            academic_year_id: group.unit.academicYearId, academic_year: group.unit.yearNumber,
            review: "Independent Gemini review passed", written_review: { provider: "gemini", model: essayReview.model || "Gemini", reviewed_at: essayReview.at }, generated_at: new Date().toISOString(),
            source_article_ids: sourceArticleIds, source_mcq_set_ids: sourceMcqIds,
          }), category, password, group.unit.id, unit, String(group.unit.yearNumber), sourceArticleIds[0] || sourceMcqIds[0] || null, generationKey],
        );
        mcqId = mcq[0]?.id;
        if (!mcqId) { skipped.push(unit + ": a weekly exam already exists for this unit this week."); continue; }
        const essay = await sql.query(
          "INSERT INTO public.essays(title,category,short_answer_questions,long_answer_questions,published,article_id) VALUES($1,$2,$3::jsonb,$4::jsonb,false,$5) RETURNING id",
          [title + " (Sections B & C)", category, JSON.stringify(essays.saqs), JSON.stringify(essays.laqs), sourceArticleIds[0] || null],
        );
        essayId = essay[0]?.id;
        if (!essayId) throw new Error("Written paper could not be saved.");
        await sql.query("UPDATE public.essays SET published=true,updated_at=now() WHERE id=$1", [essayId]);
        await sql.query("UPDATE public.mcq_sets SET published=true,updated_at=now() WHERE id=$1", [mcqId]);
        created.push({
        year: group.unit.yearNumber, unit, unit_id: group.unit.id,
        academic_year_id: group.unit.academicYearId, exam_id: mcqId,
        title: mcq[0].title, mcq_count: questions.length,
        saq_count: essays.saqs.length, laq_count: essays.laqs.length, layout,
      });
      } catch (error) {
        if (essayId) await sql.query("DELETE FROM public.essays WHERE id=$1", [essayId]).catch(() => {});
        if (mcqId) await sql.query("DELETE FROM public.mcq_sets WHERE id=$1", [mcqId]).catch(() => {});
        skipped.push(unit + ": " + (error instanceof Error ? error.message : String(error)));
      }
    }
    return send(res, 200, {
      success: true, unit_count: created.length, exams: created, skipped,
      tried: chosen.map((x) => ({ year: x.unit.yearNumber, unit_id: x.unit.id, unit: x.unit.name })),
      already_covered: alreadyCovered,
      unresolved_source_count: unresolvedSources,
    });
  } catch (error) {
    console.error("[generate-exam]", error instanceof Error ? error.message : String(error));
    return send(res, 500, { error: error instanceof Error ? error.message : "Exam generation failed." });
  }
}
