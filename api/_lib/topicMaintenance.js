import { plainGuide, splitPractice } from "../../src/lib/guideNote.js";
import { numberTitle, setAddress } from "./setAddress.js";
import { neon } from "@neondatabase/serverless";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { pickSubject } from "../../supabase/functions/_shared/topicParts.js";
import { askGroqDraft, generateReviewedTopicPage } from "../../supabase/functions/_shared/topicAi.js";
import { generateCheckedDeep, checkContent } from "../../supabase/functions/_shared/contentCheck.js";
import { supabaseAiEnv } from "./supabaseAiEnv.js";
import { mergeFlashcards } from "./flashcardMerge.js";
import { hardenBatch, weakness } from "../../supabase/functions/_shared/mcqHarden.js";
import { placeNewQuestions } from "../../supabase/functions/_shared/mcqPositions.js";
import { cleanTopicTitle } from "../../supabase/functions/_shared/topicTitle.js";
import { isComprehensiveTopicPage } from "../../src/lib/topicQuality.js";
import { writtenAlready } from "./sameTopic.js";
import { sweepBatch, restoreStuckTopics } from "./contentSweep.js";
import { LAYOUT_RULES, prepareNote } from "../../src/lib/noteClean.js";
import { newsTask } from "./newsDesk.js";
import { nextTask } from "./nextDesk.js";
import { fairTask } from "./fairDesk.js";
import { paperTask } from "./paperDesk.js";
import { onlyFair } from "../../supabase/functions/_shared/fairMcq.js";
import { wrapFigures } from "./wrapFigures.js";
import launch from "../../src/data/newsLaunch.json";
import nextLaunch from "../../src/data/nextLaunch.json";

const AUDIENCE = "ompathstudy-topic-maintenance";
const REPOSITORY = "hydrocephcare/story-weave-box";
const WORKFLOW_REFS = new Set([
  "hydrocephcare/story-weave-box/.github/workflows/topics-daily.yml@refs/heads/main",
  "hydrocephcare/story-weave-box/.github/workflows/zone-daily.yml@refs/heads/main",
  "hydrocephcare/story-weave-box/.github/workflows/news-desk.yml@refs/heads/main",
  "hydrocephcare/story-weave-box/.github/workflows/questions-desk.yml@refs/heads/main",
  "hydrocephcare/story-weave-box/.github/workflows/next-desk.yml@refs/heads/main",
  "hydrocephcare/story-weave-box/.github/workflows/fair-questions.yml@refs/heads/main",
]);
const jwks = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
const databaseUrl = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
let database;
const getDb = () => {
  if (!databaseUrl) throw new Error("Server-side Neon DATABASE_URL is not configured.");
  database ||= neon(databaseUrl);
  return database;
};

const TABLES = {
  articles: {
    columns: "id,title,slug,category,content,created_at,updated_at",
    where: "published = true AND deleted_at IS NULL",
    order: "created_at DESC",
  },
  mcq_sets: {
    columns: "id,title,slug,category,questions,created_at,updated_at",
    where: "published = true AND deleted_at IS NULL",
    order: "created_at DESC",
  },
  essays: {
    columns: "id,title,slug,category,short_answer_questions,long_answer_questions,created_at,updated_at",
    where: "published = true AND deleted_at IS NULL",
    order: "created_at DESC",
  },
  topic_pages: {
    columns: "slug,name,category,content,reviewed,updated_at,ai_review_status",
    where: "status = 'published'",
    order: "updated_at DESC",
  },
};

async function verifyWorkflow(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: "https://token.actions.githubusercontent.com",
      audience: AUDIENCE,
    });
    return payload.repository === REPOSITORY
      && payload.ref === "refs/heads/main"
      && WORKFLOW_REFS.has(String(payload.workflow_ref || ""))
      && (["push", "schedule", "workflow_dispatch"].includes(String(payload.event_name))
        // only the news desk also starts when another job on main ends
        || (payload.event_name === "workflow_run" && String(payload.workflow_ref).includes("/news-desk.yml@")));
  } catch {
    return false;
  }
}


const NOTE_PIECE = 12000;
const wholeNote = (value) => String(value || "").replace(/\r\n/g, "\n").replace(/!\[[^\]]*\]\([^)]*\)/g, "");
function cleanStudyNote(value) {
  return wholeNote(value).slice(0, NOTE_PIECE);
}
/** How many questions a note can carry: one for about every 500 characters, 40 at most. */
export const bankGoal = (value) => Math.min(40, Math.round(wholeNote(value).length / 500));
/** The part of a long note that the questions made so far have not reached yet. */
export function notePart(value, have = 0) {
  const text = wholeNote(value);
  if (text.length <= NOTE_PIECE || !have) return text.slice(0, NOTE_PIECE);
  const start = Math.min(text.length - NOTE_PIECE, Math.round(text.length * Math.min(1, have / Math.max(1, bankGoal(value)))));
  const line = text.indexOf("\n", start);
  return text.slice(line >= 0 && line - start < 400 ? line + 1 : start, start + NOTE_PIECE);
}
// what is known about a set (who checked it, when) is kept when a note about topping up is added
const topUpNote = (old, note, finished) => {
  let known = {}; try { known = JSON.parse(old || "{}") || {}; } catch { known = {}; }
  return JSON.stringify({ ...(typeof known === "object" ? known : {}), topped: true, topup_note: note, ...(finished ? { topup: 2 } : {}) });
};
function parseNoteMcqs(raw) {
  const text=String(raw||""); const start=text.indexOf("["); const end=text.lastIndexOf("]");
  if(start<0||end<=start)return [];
  let data; try{data=JSON.parse(text.slice(start,end+1));}catch{return [];}
  if(!Array.isArray(data))return [];
  return data.filter(q=>q?.question&&Array.isArray(q.options)&&q.options.length>=4&&Number.isInteger(q.correct_answer)&&q.correct_answer>=0&&q.correct_answer<=3)
    .map(q=>({question:String(q.question).trim(),options:q.options.slice(0,4).map(x=>String(x).trim()),correct_answer:q.correct_answer,explanation:String(q.explanation||"").trim()}))
    .filter(q=>q.question.length>=12&&q.options.every(x=>x.length>0)&&new Set(q.options.map(x=>x.toLowerCase())).size===4&&!/all of the above|none of the above/i.test(q.options.join(" ")));
}
function parseNoteCards(raw) {
  const text=String(raw||""); const start=text.indexOf("["); const end=text.lastIndexOf("]");
  if(start<0||end<=start)return [];
  let data; try{data=JSON.parse(text.slice(start,end+1));}catch{return [];}
  if(!Array.isArray(data))return [];
  const seen=new Set();
  return data.filter(c=>c?.question&&c?.answer).map(c=>({question:String(c.question).trim(),answer:Array.isArray(c.answer)?c.answer.map(x=>"- "+String(x)).join("\n"):String(c.answer).trim()}))
    .filter(c=>{const key=c.question.toLowerCase().replace(/[^a-z0-9]+/g," ").slice(0,60);if(key.length<8||seen.has(key)||c.answer.length<30)return false;seen.add(key);return true;});
}
function dedupeNoteMcqs(items, existing=[]) {
  const seen=new Set(existing.map(q=>String(q.question||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().slice(0,60)));
  return items.filter(q=>{const key=q.question.toLowerCase().replace(/[^a-z0-9]+/g," ").trim().slice(0,60);if(seen.has(key))return false;seen.add(key);return true;});
}

// Free AI tiers write about 60 tokens a second and one request may last under a minute, so a long list is
// asked for in small pieces that run side by side, then merged. Each piece is tried twice.
export async function askInPieces(pieces, ask, parse) {
  let answered = false, problem = null;
  const run = async (piece, index) => {
    await new Promise((resolve) => setTimeout(resolve, index * 300));
    for (let attempt = 0; attempt < 2; attempt++) {
      try { const reply = await ask(piece, index); answered = true; const found = parse(reply.text); if (found.length) return found; } catch (error) { problem = error; /* try once more */ }
    }
    return [];
  };
  const all = (await Promise.all(pieces.map(run))).flat();
  // no writer answered at all: that is a busy AI, not a poor note, so say what really happened
  if (!answered && problem) throw problem;
  return all;
}
const MCQ_FOCUS = ["definition, causes and pathophysiology", "clinical features and diagnosis", "investigations and differential diagnosis", "management, pharmacology and complications"];
const CARD_FOCUS = ["definition, causes and pathophysiology", "clinical features and classification", "investigations and differentials", "management, pharmacology, complications and prognosis"];
/** The fewest usable questions worth saving: 8 for a new set, fewer when only a few were asked for to fill up an existing set. */
export const fewestMcqs = (asked) => Math.max(Math.ceil(asked * 0.55), Math.min(8, asked - 2));
async function generateNoteMcqs(article, env, count=16, avoid=[]) {
  const text=notePart(article.content,avoid.length);
  const perPiece=Math.max(3,Math.ceil(count/6)), pieces=Array.from({length:Math.ceil(count/perPiece)},(_,i)=>Math.min(perPiece,count-i*perPiece));
  const make=(n,i)=>`Write exactly ${n} challenging single-best-answer MCQs for medical students from this study note. Focus on: ${MCQ_FOCUS[i%MCQ_FOCUS.length]}.
Most should be short clinical vignettes. Each question must have exactly four plausible options, one best answer, a 0-based correct_answer index, and a concise explanation.
Do not use all/none of the above. Do not make the correct option conspicuously longer. Use only supported facts; never invent doses or diagnostic criteria.
Return ONLY a JSON array of objects: {"question":"...","options":["...","...","...","..."],"correct_answer":0,"explanation":"..."}.
TOPIC: ${article.title} | ${article.category}
AVOID REPEATING: ${avoid.slice(-40).map(q=>String(q).slice(0,120)).join("\n")}
SOURCE NOTE:
${text}`;
  let questions=await askInPieces(pieces,(n,i)=>askGroqDraft(make(n,i),{env,plain:true,timeoutMs:50000,maxTokens:2200}),parseNoteMcqs);
  if(questions.length<fewestMcqs(count))throw new Error("MCQ generation returned too few valid questions.");
  const weak=questions.map((q,i)=>weakness(q).some(w=>w!=="recall")?i:-1).filter(i=>i>=0).slice(0,8);
  if(weak.length){try{const fixed=await hardenBatch(env,weak.map(i=>questions[i]),{subject:article.title+" ("+article.category+")"});weak.forEach((i,k)=>{if(fixed[k])questions[i]={...fixed[k]};});}catch{}}
  // what still gives itself away is repaired once more, or left out
  const say=p=>askGroqDraft(p,{env,plain:true,timeoutMs:30000,maxTokens:2600}).then(r=>r.text);
  questions=await onlyFair(questions,{write:say,answer:say,subject:article.title});
  questions=placeNewQuestions(dedupeNoteMcqs(questions,avoid));
  const review=await checkContent({title:article.title,kind:"medical multiple-choice questions",text:JSON.stringify(questions),env,timeoutMs:45000});
  if(!review.validated)throw new Error("MCQs failed independent medical review: "+(review.issues||[]).slice(0,3).map(x=>x.problem).join("; "));
  return {questions,review};
}
async function generateNoteFlashcards(article, env) {
  const text=cleanStudyNote(article.content).slice(0,10000);
  const count=Math.max(10,Math.min(22,Math.round(text.length/450)));
  const perPiece=6, pieces=Array.from({length:Math.ceil(count/perPiece)},(_,i)=>Math.min(perPiece,count-i*perPiece));
  const make=(n,i)=>`Create ${n} high-yield revision flashcards for medical students from this study note. Focus on: ${CARD_FOCUS[i%CARD_FOCUS.length]}.
Each card covers one distinct angle supported by the note.
Each answer is 35–60 words: a direct answer, then 3–4 short explanatory lines, and a final Related line. No invented doses or criteria.
Return ONLY JSON array: [{"question":"...","answer":"..."}].
TOPIC: ${article.title} | ${article.category}
SOURCE NOTE:
${text}`;
  const seenQ=new Set();
  const cards=(await askInPieces(pieces,(n,i)=>askGroqDraft(make(n,i),{env,plain:true,timeoutMs:50000,maxTokens:2600}),parseNoteCards))
    .filter(c=>{const k=String(c.question||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().slice(0,60);if(!k||seenQ.has(k))return false;seenQ.add(k);return true;});
  if(cards.length<8)throw new Error("Flashcard generation returned too few distinct usable cards.");
  const review=await checkContent({title:article.title,kind:"medical revision flashcards",text:JSON.stringify(cards),env,timeoutMs:45000});
  if(!review.validated)throw new Error("Flashcards failed independent medical review: "+(review.issues||[]).slice(0,3).map(x=>x.problem).join("; "));
  return { cards, review };
}

function deepReady(deep) {
  return Boolean(deep?.checked) && (deep?.sections?.length || 0) >= 7
    && (deep?.vivas?.length || 0) >= 12 && (deep?.mcqs?.length || 0) >= 6
    && (deep?.cases?.length || 0) >= 2 && (deep?.facts?.length || 0) >= 6
    && (deep?.mistakes?.length || 0) >= 5 && (deep?.exam?.length || 0) >= 12;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!(await verifyWorkflow(req))) return res.status(401).json({ error: "A valid Ompath topic-maintenance workflow token is required." });

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const task = String(body.task || "");
  const aiEnv = supabaseAiEnv(req, { workflow: true });

  try {
    if (task === "health") {
      // every run starts here, so a page left behind by a writer that died comes back within hours and not after days
      const back = await restoreStuckTopics(getDb());
      const rows = await getDb()`SELECT count(*)::int AS count FROM public.topic_pages WHERE status = 'published'`;
      return res.status(200).json({ ok: true, publishedTopics: Number(rows[0]?.count || 0), restored: back.length });
    }


    if (task === "wrap-figures") {
      const year = Number(body.year);
      if (!Number.isInteger(year) || year < 2026 || year > 2100) return res.status(400).json({ error: "A year is needed." });
      return res.status(200).json(await wrapFigures(getDb(), year));
    }

    if (task.startsWith("next-")) {
      const result = await nextTask(task, body, { db: getDb, env: aiEnv, first: nextLaunch });
      if (result) return res.status(result.status).json(result.data);
    }
    if (task.startsWith("fair-")) {
      const result = await fairTask(task, body, { db: getDb, env: aiEnv });
      if (result) return res.status(result.status).json(result.data);
    }
    if (task.startsWith("paper-")) {
      const result = await paperTask(task, body, { db: getDb, env: aiEnv });
      if (result) return res.status(result.status).json(result.data);
    }
    if (task.startsWith("news-")) {
      const result = await newsTask(task, body, { db: getDb, env: aiEnv, launch });
      if (result) return res.status(result.status).json(result.data);
    }

    if (task === "demand") {
      // Totals only: which topic pages were opened and what was searched for. Neither says who.
      const [views, searches] = await Promise.all([
        getDb()`SELECT substr(path, 8) AS slug, sum(views)::int AS n FROM public.site_page_daily WHERE path LIKE '/topic/%' AND day > current_date - 60 GROUP BY 1 ORDER BY 2 DESC LIMIT 2000`,
        getDb()`SELECT query, sum(searches)::int AS n, sum(zero_results)::int AS nothing FROM public.site_search_daily WHERE day > current_date - 60 GROUP BY 1 ORDER BY 2 DESC LIMIT 1000`,
      ]);
      return res.status(200).json({ success: true, views, searches });
    }
    if (task === "year-coverage") {
      // Canonical unit ownership is authoritative; legacy category labels are a fallback.
      const rows = await getDb()`SELECT ay.year_number,
        (SELECT count(*)::int FROM public.articles a WHERE a.published=true AND a.deleted_at IS NULL
          AND (EXISTS (SELECT 1 FROM public.units u WHERE u.id=a.unit_id AND u.academic_year_id=ay.id)
            OR (a.unit_id IS NULL AND a.category ~ ('^Year '||ay.year_number::text||'([^0-9]|$)')))) AS articles,
        (SELECT count(*)::int FROM public.mcq_sets m WHERE m.published=true AND m.deleted_at IS NULL
          AND (EXISTS (SELECT 1 FROM public.units u WHERE u.id=m.unit_id AND u.academic_year_id=ay.id)
            OR (m.unit_id IS NULL AND (m.category ~ ('^Year '||ay.year_number::text||'([^0-9]|$)') OR m.category ~ ('^(Weekly Exam|Spot Exam): Year '||ay.year_number::text||':'))))) AS mcqs,
        (SELECT count(*)::int FROM public.flashcard_sets f WHERE f.published=true AND f.deleted_at IS NULL
          AND (EXISTS (SELECT 1 FROM public.units u WHERE u.id=f.unit_id AND u.academic_year_id=ay.id)
            OR (f.unit_id IS NULL AND f.category ~ ('^Year '||ay.year_number::text||'([^0-9]|$)')))) AS flashcards,
        (SELECT count(*)::int FROM public.essays e
          LEFT JOIN public.articles a ON a.id=e.article_id AND a.published=true AND a.deleted_at IS NULL
          WHERE e.published=true AND e.deleted_at IS NULL
            AND ((a.unit_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.units u WHERE u.id=a.unit_id AND u.academic_year_id=ay.id))
              OR (a.id IS NOT NULL AND a.unit_id IS NULL AND a.category ~ ('^Year '||ay.year_number::text||'([^0-9]|$)'))
              OR (a.id IS NULL AND e.category ~ ('(^|: )Year '||ay.year_number::text||'([^0-9]|$)')))) AS exams
        FROM public.academic_years ay WHERE ay.year_number BETWEEN 1 AND 6 ORDER BY ay.year_number`;
      return res.status(200).json({ success: true, years: rows });
    }

    if (task === "year-unit-note") {
      const units = await getDb()`SELECT u.id,u.name,u.slug,u.description,u.learning_objectives,u.legacy_category,ay.year_number
        FROM public.units u
        JOIN public.academic_years ay ON ay.id=u.academic_year_id
        WHERE u.published=true AND ay.year_number IN (5,6)
          AND NOT EXISTS (
            SELECT 1 FROM public.articles a
            WHERE a.published=true AND a.deleted_at IS NULL
              AND (a.unit_id=u.id OR (
                a.category=u.legacy_category
                AND a.title !~* '(mcq|question|exam|paper|quiz|bank|saq|osce|past)'
              ))
          )
        ORDER BY ay.year_number ASC,u.display_order,u.name
        LIMIT 1`;
      const unit = units[0];
      if (!unit) return res.status(200).json({ success: true, done: true });
      const title = String(unit.name).trim().replace(/^Senior Clerkship in /i, "");
      const category = String(unit.legacy_category || ("Year " + unit.year_number + ": " + unit.name)).slice(0, 120);
      const context = [
        "Academic year: " + unit.year_number,
        "Unit: " + unit.name,
        unit.description || "",
        unit.learning_objectives || "",
      ].filter(Boolean).join("\n").slice(0, 5000);
      const prompt = `You are a senior doctor writing the OmpathStudy page on the medical subject below, for readers in any country.
Start with one plain paragraph of two or three sentences that says what the subject covers and why it matters to patients. Then teach it.
Never mention the page itself ("this guide", "this article"), the syllabus, final-year students, exams or any one country's health service.
Explain mechanisms and clinical reasoning in short paragraphs and plain words. Use British spelling.
Do not invent protocols, statistics, references, drug doses or diagnostic thresholds. Where management depends on local guidelines or patient factors, say so once, where it matters.
Cover the relevant anatomy and physiology, classification, presentation, differential diagnosis, investigations with their interpretation, treatment and drug safety, complications, prevention and follow-up. Fit the headings to the subject and leave out what does not apply.
Write at least 1,400 useful words under at least 7 short level-two headings of two to five words (## Common fractures). Never number a heading and never repeat one.
Finish with the heading "## Practice questions" and at least 8 questions in exactly this form, each about a patient or a decision:
### Question 1
The question
A. option
B. option
C. option
D. option
**Answer:** B
**Explanation:** why B is right and the closest other option is wrong
The four options must be similar in length and style, so that the right one cannot be guessed by its look, and the right letter must vary.
Output only the finished Markdown, with no title line and no code fences.
${LAYOUT_RULES}

UNIT CONTEXT:
${context}`;
      let draft = await askGroqDraft(prompt, { env: aiEnv, plain: true, timeoutMs: 90000, maxTokens: 9000 });
      let content = String(draft.text || "").replace(/^\`\`\`(?:markdown|md)?\s*/i, "").replace(/\`\`\`\s*$/, "").trim();
      const quality = (text) => ({
        words: text.split(/\s+/).filter(Boolean).length,
        sections: (text.match(/^##\s+(?!practice)\S/gim) || []).length,
        questions: splitPractice(text).mcqs.length,
      });
      let metrics = quality(content);
      let review = null;
      for (let round = 0; round < 2; round++) {
        if (metrics.words < 1400 || metrics.sections < 7 || metrics.questions < 8) {
          const issues = [
            metrics.words < 1400 ? "The article is too short (" + metrics.words + " words; at least 1,400 required)." : "",
            metrics.sections < 7 ? "It has only " + metrics.sections + " sections; at least 7 are required." : "",
            metrics.questions < 8 ? "It has only " + metrics.questions + " practice questions in the required form; at least 8 are required, each with four lettered options on their own lines, an **Answer:** letter and an **Explanation:**." : "",
          ].filter(Boolean);
          if (round === 1) throw new Error("Generated unit guide failed structural checks: " + issues.join(" "));
          draft = await askGroqDraft("Expand and correct this article to satisfy every requirement. Preserve accurate content; do not invent local guidelines, doses, statistics or references.\n" + issues.join("\n") + "\n\nARTICLE:\n" + content, { env: aiEnv, plain: true, timeoutMs: 90000, maxTokens: 9500 });
          content = String(draft.text || "").trim();
          metrics = quality(content);
          continue;
        }
        review = await checkContent({ title, kind: "senior medical student clinical teaching article", text: content, env: aiEnv, timeoutMs: 45000 });
        if (review.validated === true && review.model) break;
        if (round === 1) throw new Error("Gemini clinical review did not pass; the unit guide was not published.");
        const findings = (review.issues || []).map((item, index) => (index + 1) + ". " + item.problem + " Correct: " + item.fix).join("\n");
        draft = await askGroqDraft("Correct the clinical and factual issues below, then return the complete article. Preserve the full teaching scope and structure. Do not invent doses, statistics, references or local protocols.\nISSUES:\n" + findings + "\n\nARTICLE:\n" + content, { env: aiEnv, plain: true, timeoutMs: 90000, maxTokens: 9500 });
        content = String(draft.text || "").trim();
        metrics = quality(content);
      }
      if (!review?.validated || !review?.model) throw new Error("Independent Gemini clinical review was not completed.");
      const ready = prepareNote(plainGuide(content), { title });
      if (ready.reasons.length) return res.status(422).json({ error: "held: " + ready.reasons.join(", ") });
      content = ready.content;
      const slug = ("year-" + unit.year_number + "-" + String(unit.slug || unit.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-notes").slice(0, 110).replace(/-+$/g, "");
      const opening = content.split(/\n{2,}/).find((p) => /^[A-Z]/.test(p.trim())) || "";
      const metaDescription = opening.replace(/[*_]/g, "").replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+(?=[A-Z])/)[0].slice(0, 300) || unit.name + ": causes, assessment, investigations and treatment.";
      const originalNotes = JSON.stringify({ source: "academic_unit", unit_id: unit.id, generator: draft.model || "AI", reviewer: review.model, reviewed_at: review.at || new Date().toISOString() });
      const saved = await getDb()`INSERT INTO public.articles
        (title,content,category,published,original_notes,slug,meta_title,meta_description,updated_at,
         tags,unit_id,content_type,content_kind,verification_status,completeness_status,
         reviewed_at,source_type,source_reference,confidence_score,requires_review,is_raw)
        SELECT ${title},${content},${category},true,${originalNotes},${slug},${title},${metaDescription},now(),
          ARRAY[${"Year " + unit.year_number},${unit.name},${"clinical revision"}],${unit.id}::uuid,
          'Medical Notes','study_note','verified','complete',now(),'ai_generated',${String(unit.id)},0.95,false,false
        WHERE NOT EXISTS (SELECT 1 FROM public.articles WHERE published=true AND deleted_at IS NULL AND (unit_id=${unit.id}::uuid OR category=${category}))
        RETURNING id,slug`;
      if (!saved.length) return res.status(200).json({ success: true, existing: true, title, year: unit.year_number });
      return res.status(200).json({ success: true, done: false, title, year: unit.year_number, articleId: saved[0].id, slug: saved[0].slug, reviewModel: review.model });
    }

    if (task === "zone-topics") {
      // Use published banks, substantial study articles and the live academic-year
      // unit catalogue. This keeps Years 5 and 6 in the daily game pool even before
      // their first MCQ bank has been generated.
      const rows = await getDb()`SELECT title,category FROM (
        SELECT title,category,updated_at FROM public.mcq_sets
          WHERE published=true AND deleted_at IS NULL AND title IS NOT NULL
        UNION ALL
        SELECT title,category,updated_at FROM public.articles
          WHERE published=true AND deleted_at IS NULL AND category ~ '^Year [1-6]'
            AND length(content)>=1500
            AND title !~* '(mcq|question bank|past paper|exam paper|quiz set)'
        UNION ALL
        SELECT u.name AS title,coalesce(u.legacy_category,'Year '||ay.year_number||': '||u.name) AS category,u.updated_at
          FROM public.units u JOIN public.academic_years ay ON ay.id=u.academic_year_id
          WHERE u.published=true AND ay.year_number BETWEEN 1 AND 6
      ) AS sources
      ORDER BY updated_at DESC LIMIT 2000`;
      const seen = new Set();
      const topics = rows.map((row) => {
        const year = /^Year\s*(\d)/i.exec(String(row.category || ""))?.[1];
        const name = String(row.title || "").replace(/\b(MCQs?|questions?|quiz|set|part)\b.*$/i, "")
          .replace(/[–—:|-]\s*$/, "").replace(/\s+/g, " ").trim();
        return { year: year ? Number(year) : 0, name, unit: String(row.category || "").replace(/^Year\s*\d\s*:\s*/i, "") };
      }).filter((item) => item.year >= 1 && item.year <= 6 && item.name.length > 3 && item.name.length < 60
        && !seen.has(item.name.toLowerCase()) && seen.add(item.name.toLowerCase()));
      return res.status(200).json({ topics });
    }

    if (task === "zone-write") {
      const kind = String(body.kind || "");
      const topic = body.topic && typeof body.topic === "object" ? body.topic : {};
      const name = String(topic.name || "").trim().slice(0, 100);
      const year = Number(topic.year);
      const unit = String(topic.unit || "").trim().slice(0, 100);
      if (!["quiz", "case", "drug"].includes(kind) || name.length < 4 || !Number.isInteger(year) || year < 1 || year > 6) {
        return res.status(400).json({ error: "Invalid daily game request." });
      }
      const groqEnv = aiEnv;
      const geminiEnv = aiEnv;
      const prompts = {
        quiz: `Write 10 multiple-choice questions on "${name}" (${unit}) for a Year ${year} MBChB student.`,
        case: `Write 8 short clinical case questions on "${name}" (${unit}) for a Year ${year} MBChB student. Each needs a 2–3 sentence vignette and asks for the most likely diagnosis or next best step.`,
        drug: `Write 8 pharmacology questions related to "${name}" (${unit}) for a Year ${year} MBChB student: drug class, mechanism, indication or characteristic adverse effect.`,
      };
      const label = kind === "case" ? "Case Showdown" : kind === "drug" ? "Drug Duel" : "Quiz";
      const parse = (raw) => {
        try {
          const text = String(raw || "");
          const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
          const list = Array.isArray(parsed) ? parsed : (parsed.questions || parsed.items || []);
          return list.map((item) => {
            if (!item) return null;
            const options = (item.options || item.choices || item.answers || []).map((option) => String(option).replace(/^\s*[A-Fa-f][\).:]\s+/, "").slice(0, 200));
            let correct = item.correct ?? item.answer ?? item.correct_index ?? item.correctIndex;
            if (typeof correct === "string") {
              const letter = /^\s*([A-Fa-f])\b/.exec(correct);
              correct = /^\d+$/.test(correct.trim()) ? Number(correct) : letter ? letter[1].toUpperCase().charCodeAt(0) - 65 : options.findIndex((option) => option.toLowerCase() === correct.trim().toLowerCase());
            }
            return { q: String(item.q || item.question || item.stem || "").slice(0, 700), options, correct, explanation: String(item.explanation || item.rationale || "").slice(0, 400) };
          }).filter((item) => item && item.q && item.options.length >= 3 && item.options.length <= 6
            && Number.isInteger(item.correct) && item.correct >= 0 && item.correct < item.options.length
            && new Set(item.options).size === item.options.length)
            .map((item) => ({ ...item, ai: true, kind: kind === "case" ? "case" : kind === "drug" ? "drug" : "mcq" }));
        } catch { return []; }
      };
      const prompt = prompts[kind] + " Reply with ONLY a JSON object of this exact shape: {\"questions\":[{\"q\":\"question text\",\"options\":[\"option 1\",\"option 2\",\"option 3\",\"option 4\"],\"correct\":0,\"explanation\":\"one sentence\"}]}. \"correct\" is the zero-based index of the best option. Each question has four options and one clearly best answer. No all-of-the-above. Use standard medical terminology and accepted medical facts only.";
      const draft = await askGroqDraft(prompt, { env: groqEnv, plain: true, timeoutMs: 45000, maxTokens: 5000 });
      let questions = parse(draft.text);
      if (questions.length < 5) questions = parse((await askGroqDraft(prompt, { env: groqEnv, plain: true, timeoutMs: 40000, maxTokens: 5000 })).text);
      if (questions.length < 5) return res.status(422).json({ validated: false, error: "The AI returned too few valid questions." });
      let review = await checkContent({ title: name + " " + label, kind: "medical MCQ, clinical case and pharmacology questions", text: JSON.stringify(questions), env: geminiEnv, timeoutMs: 45000 });
      if (!review.validated) {
        const repairPrompt = "Correct the medical or examination-quality problems listed below. Preserve the topic and year level. Ensure one best answer, plausible distractors and a clear explanation. Use accepted medical knowledge only. Output ONLY the complete JSON object with a questions array.\nISSUES:\n"
          + (review.issues || []).map((item, index) => (index + 1) + ". " + item.problem + " Fix: " + item.fix).join("\n")
          + "\nQUESTIONS:\n" + JSON.stringify(questions);
        const fixed = await askGroqDraft(repairPrompt, { env: groqEnv, plain: true, timeoutMs: 45000, maxTokens: 5000 });
        questions = parse(fixed.text);
        if (questions.length < 5) return res.status(422).json({ validated: false, error: "The repaired question set was incomplete." });
        review = await checkContent({ title: name + " " + label, kind: "medical MCQ, clinical case and pharmacology questions", text: JSON.stringify(questions), env: geminiEnv, timeoutMs: 45000 });
      }
      if (!review.validated) return res.status(422).json({ validated: false, issues: review.issues || [] });
      return res.status(200).json({ validated: true, questions, reviewModel: review.model || null });
    }


    if (task === "note-mcqs") {
      const candidate = body.article_id
        ? [{ id: String(body.article_id) }]
        : body.only==="topup" ? [] : await getDb().query("SELECT id FROM public.note_mcq_candidates(1)");
      // Work through substantial medical articles outside Year-labelled categories too.
      // Put this queue first so repeated daily calls progressively cover the full library.
      // A study note that ends with a few questions of its own is still a study note, so only the title decides.
      if (!body.article_id && body.only!=="topup" && !candidate.length) {
        const extra = await getDb().query("SELECT a.id FROM public.articles a WHERE a.published=true AND a.deleted_at IS NULL AND a.category !~* '^(stories|test me|news|announcements?|community|contests?)$' AND length(a.content) BETWEEN 2500 AND 150000 AND a.title !~* '(mcq|question|exam|paper|quiz|bank|saq|osce|past|q&a|assessment|\\mcat\\M)' AND NOT EXISTS (SELECT 1 FROM public.mcq_sets m WHERE m.source_reference=a.id::text AND m.deleted_at IS NULL) AND NOT EXISTS (SELECT 1 FROM public.mcq_sets m WHERE m.source_type='note_generated' AND m.deleted_at IS NULL AND m.published=true AND m.category=a.category AND m.title=left(a.title,80) || ': MCQs') ORDER BY a.created_at ASC LIMIT 1");
        candidate.push(...extra);
      }
      if (!candidate.length) {
        const top = body.set_id ? [{ id: String(body.set_id) }] : await getDb().query(`SELECT m.id FROM public.mcq_sets m JOIN public.articles a ON a.id::text=m.source_reference AND a.published=true AND a.deleted_at IS NULL WHERE m.source_type='note_generated' AND m.published=true AND m.deleted_at IS NULL AND jsonb_typeof(m.questions)='array' AND coalesce(m.original_notes,'') NOT LIKE '%"topup":2%' AND jsonb_array_length(m.questions)+6<=LEAST(40,round(length(a.content)/500.0)) ORDER BY jsonb_array_length(m.questions),m.created_at LIMIT 1`);
        if (!top.length) return res.status(200).json({ success: true, done: true });
        const sets = await getDb().query("SELECT id,title,category,questions,source_reference,original_notes FROM public.mcq_sets WHERE id=$1::uuid LIMIT 1",[top[0].id]);
        const set=sets[0]; if(!set) return res.status(404).json({error:"MCQ bank not found."});
        const src=await getDb().query("SELECT id,title,category,content,unit_id FROM public.articles WHERE id=$1::uuid LIMIT 1",[set.source_reference]);
        const article=src[0]; if(!article) return res.status(200).json({success:true,status:"no source"});
        const have=Array.isArray(set.questions)?set.questions:[];
        const needed=Math.max(0,bankGoal(article.content)-have.length);
        if(needed<4){await getDb().query("UPDATE public.mcq_sets SET original_notes=$2,updated_at=now() WHERE id=$1::uuid",[set.id,topUpNote(set.original_notes,"already enough",true)]);return res.status(200).json({success:true,status:"already enough"});}
        let extra;
        try{extra=await generateNoteMcqs(article,aiEnv,Math.min(needed,16),have.map(q=>q.question));}
        catch(error){
          // this set already has its questions: when no good extra ones can be made it is left as it is, so it does not block the sets behind it
          if(!/too few valid|failed independent/i.test(String(error?.message)))throw error;
          await getDb().query("UPDATE public.mcq_sets SET original_notes=$2,updated_at=now() WHERE id=$1::uuid",[set.id,topUpNote(set.original_notes,"no good extra questions",true)]);
          return res.status(200).json({success:true,status:"left as it is",title:set.title});
        }
        const merged=[...have,...placeNewQuestions(dedupeNoteMcqs(extra.questions,have.map(q=>q.question)),{existing:have})];
        await getDb().query("UPDATE public.mcq_sets SET questions=$2::jsonb,meta_description=$3,original_notes=$4,unit_id=COALESCE(unit_id,$5::uuid),updated_at=now() WHERE id=$1::uuid",[set.id,JSON.stringify(merged),`${merged.length} practice MCQs with explanations on ${String(article.title).slice(0,70)}, written from Ompath Study notes.`,topUpNote(set.original_notes,"added "+(merged.length-have.length),merged.length-have.length<3),article.unit_id]);
        return res.status(200).json({success:true,status:"topped up",title:set.title,questions:merged.length,added:merged.length-have.length});
      }
      const rows=await getDb().query("SELECT id,title,category,content,unit_id FROM public.articles WHERE id=$1::uuid AND published=true AND deleted_at IS NULL LIMIT 1",[candidate[0].id]);
      const article=rows[0]; if(!article)return res.status(404).json({error:"Published study note not found."});
      const questionsResult=await generateNoteMcqs(article,aiEnv,Math.max(10,Math.min(20,Math.round(cleanStudyNote(article.content).length/500))));
      const title=`${cleanTopicTitle(article.title)}: MCQs`;
      const slug=setAddress(title,article.id);
      await getDb().query("INSERT INTO public.mcq_sets(title,slug,category,questions,published,source_reference,source_type,meta_description,original_notes,unit_id,updated_at) VALUES($1,$2,$3,$4::jsonb,true,$5,'note_generated',$6,$7,$8::uuid,now())",[title,slug,article.category,JSON.stringify(questionsResult.questions),String(article.id),`${questionsResult.questions.length} practice MCQs with explanations on ${cleanTopicTitle(article.title)}, written from Ompath Study notes.`,JSON.stringify({type:"note_mcqs",article_id:article.id,generated_at:new Date().toISOString(),reviewed:true,review_provider:questionsResult.review.provider||"gemini",review_model:questionsResult.review.model||null,reviewed_at:questionsResult.review.at||new Date().toISOString()}),article.unit_id]);
      await numberTitle(getDb(),"mcq_sets",slug,title,article.category);
      return res.status(200).json({success:true,title:article.title,questions:questionsResult.questions.length,reviewed:true,reviewProvider:questionsResult.review.provider||"gemini"});
    }

    if (task === "note-flashcards") {
      let candidate=body.article_id?[{id:String(body.article_id)}]:await getDb().query("SELECT id FROM public.note_flashcard_candidates(1)");
      // Work through substantial medical articles outside Year-labelled categories too.
      if(!body.article_id){
        const extra=await getDb().query("SELECT a.id FROM public.articles a WHERE a.published=true AND a.deleted_at IS NULL AND a.category !~* '^(stories|test me|news|announcements?|community|contests?)$' AND NOT (a.category ~ '^Year [0-9]') AND length(a.content) BETWEEN 2500 AND 150000 AND a.title !~* '(mcq|question|exam|paper|quiz|bank|saq|osce|past)' AND a.content !~* '(multiple choice|short answer questions)' AND NOT EXISTS (SELECT 1 FROM public.flashcard_sets f WHERE f.source_reference=a.id::text AND f.deleted_at IS NULL) AND NOT EXISTS (SELECT 1 FROM public.flashcard_sets f WHERE f.deleted_at IS NULL AND f.published=true AND f.category=a.category AND f.title=left(a.title,80) || ': Flashcards') ORDER BY a.created_at ASC LIMIT 1");
        candidate.unshift(...extra);
      }
      let upgrade=null;
      if(!candidate.length){
        const old=await getDb().query(`SELECT id,source_reference,cards FROM public.flashcard_sets WHERE source_type='note_generated' AND published=true AND deleted_at IS NULL AND coalesce(original_notes,'') NOT LIKE '%"v":2%' AND source_reference IS NOT NULL ORDER BY created_at ASC LIMIT 1`);
        if(old.length){candidate=[{id:old[0].source_reference}];upgrade={id:old[0].id,cards:Array.isArray(old[0].cards)?old[0].cards:[]};}
      }
      if(!candidate.length)return res.status(200).json({success:true,done:true});
      const rows=await getDb().query("SELECT id,title,category,content,unit_id FROM public.articles WHERE id=$1::uuid AND published=true AND deleted_at IS NULL LIMIT 1",[candidate[0].id]);
      const article=rows[0];if(!article)return res.status(404).json({error:"Published study note not found."});
      const cardsResult=await generateNoteFlashcards(article,aiEnv);
      const cards=cardsResult.cards;
      const mergedCards=upgrade ? mergeFlashcards(upgrade.cards,cards) : cards;
      const addedCards=mergedCards.length-(upgrade?.cards?.length || 0);
      const description=`${mergedCards.length} flashcards to revise ${cleanTopicTitle(article.title)}, written from Ompath Study notes.`;
      const meta=JSON.stringify({type:"note_flashcards",v:2,article_id:article.id,generated_at:new Date().toISOString(),reviewed:true,review_provider:cardsResult.review.provider||"gemini",review_model:cardsResult.review.model||null,reviewed_at:cardsResult.review.at||new Date().toISOString(),newly_reviewed_cards:cards.length,total_preserved_cards:mergedCards.length});
      if(upgrade){
        await getDb().query("UPDATE public.flashcard_sets SET cards=$2::jsonb,original_notes=$3,meta_description=$4,unit_id=COALESCE(unit_id,$5::uuid),updated_at=now() WHERE id=$1::uuid",[upgrade.id,JSON.stringify(mergedCards),meta,description,article.unit_id]);
        return res.status(200).json({success:true,title:article.title,cards:mergedCards.length,added:addedCards,upgraded:true});
      }
      const title=`${cleanTopicTitle(article.title)}: Flashcards`;
      const slug=setAddress(title,article.id);
      await getDb().query("INSERT INTO public.flashcard_sets(title,slug,category,cards,published,source_reference,source_type,meta_description,original_notes,unit_id,updated_at) VALUES($1,$2,$3,$4::jsonb,true,$5,'note_generated',$6,$7,$8::uuid,now())",[title,slug,article.category,JSON.stringify(cards),String(article.id),description,meta,article.unit_id]);
      await numberTitle(getDb(),"flashcard_sets",slug,title,article.category);
      return res.status(200).json({success:true,title:article.title,cards:cards.length,reviewed:true,reviewProvider:cardsResult.review.provider||"gemini"});
    }

    if (task === "generate-publish") {
      await restoreStuckTopics(getDb()).catch(() => undefined);
      const name = String(body.name || "").trim();
      const category = String(body.category || "").slice(0, 60);
      const context = String(body.context || "").slice(0, 5000);
      if (name.length < 4 || name.length > 80 || name.includes("<") || name.includes(">")) {
        return res.status(400).json({ error: "Invalid topic name." });
      }
      const requestedSlug = String(body.slug || "");
      const slug = requestedSlug || name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/g, "");
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return res.status(400).json({ error: "Invalid topic slug." });
      const existingRows = await getDb()`SELECT status,content,updated_at FROM public.topic_pages WHERE slug = ${slug} LIMIT 1`;
      const existing = existingRows[0];
      if (existing?.status === "published" && isComprehensiveTopicPage(existing.content)) {
        return res.status(200).json({ ok: true, existing: true, slug, name, page: existing.content });
      }
      if (!existing) {
        const twin = await writtenAlready(getDb(), slug, name);
        if (twin) return res.status(200).json({ ok: false, reason: `same_subject_as ${twin.slug}` });
        const dailyRows = await getDb()`SELECT count(*)::int AS count FROM public.topic_pages WHERE created_at > now() - interval '1 day'`;
        if (Number(dailyRows[0]?.count || 0) >= 150) {
          return res.status(429).json({ ok: false, reason: "daily_cap", error: "The Neon topic publishing limit of 150 new pages per rolling day has been reached." });
        }
      }
      // An older, shorter page stays online while a fuller one is written; it is only replaced when the new page is ready.
      const upgrading = existing?.status === "published";
      const env = aiEnv;
      const generated = await generateReviewedTopicPage({ name, category, context }, { env });
      const generatedPage = generated?.page;
      if (!generatedPage) return res.status(422).json({ ok: false, reason: "no_page" });
      if (generatedPage.medical !== true) return res.status(200).json({ ok: true, medical: false, slug: body.slug || null, page: generatedPage });
      const page = { ...generatedPage, subject: pickSubject(generatedPage.subject, `${name} ${category}`) };
      if (!isComprehensiveTopicPage(page) || JSON.stringify(page).length > 60000) {
        return res.status(422).json({ ok: false, reason: "review_or_structure" });
      }
      if (upgrading) {
        const saved = await getDb()`UPDATE public.topic_pages
          SET content = ${JSON.stringify(page)}::jsonb, model = ${page.model || "groq"}, reviewed = false, updated_at = now(),
              generator_model = ${page.model || "groq"}, ai_review_status = 'passed', ai_review_model = ${String(page.aiReview?.model || "").slice(0, 60)},
              ai_reviewed_at = now(), ai_review_fix_rounds = ${Number(page.aiReview?.fixRounds) || 0}
          WHERE slug = ${slug} AND status = 'published' AND date_trunc('milliseconds', updated_at) = ${existing.updated_at}::timestamptz
          RETURNING slug`;
        if (!saved.length) return res.status(202).json({ ok: false, reason: "already_generating" });
        return res.status(200).json({ ok: true, existing: false, slug, name, page });
      }
      const rows = await getDb()`SELECT public.publish_topic_page_system(
        ${slug}, ${name}, ${category}, ${JSON.stringify(page)}::jsonb, ${page.model || "groq"}
      ) AS result`;
      const result = rows[0]?.result || { ok: false, reason: "empty_result" };
      if (!result.ok) return res.status(result.reason === "busy" ? 429 : 422).json(result);
      return res.status(200).json({ ...result, slug, name, page });
    }

    if (task === "publish") {
      const slug = String(body.slug || "");
      const name = String(body.name || "").trim();
      const category = String(body.category || "").slice(0, 60);
      const page = body.page;
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !name || name.length > 80) {
        return res.status(400).json({ error: "Invalid topic identity." });
      }
      if (!isComprehensiveTopicPage(page)
          || JSON.stringify(page).length > 60000
          || (/https?:|javascript:|data:text/i.test(JSON.stringify(page)) || JSON.stringify(page).toLowerCase().includes("www.") || /<[a-z/!]/i.test(JSON.stringify(page)) || /(?:onerror|onload) *=/i.test(JSON.stringify(page)))) {
        return res.status(400).json({ error: "Topic did not pass the publication safeguards." });
      }
      const rows = await getDb()`SELECT public.publish_topic_page(
        ${slug}, ${name}, ${category}, ${JSON.stringify(page)}::jsonb, ${page.model || "groq"}
      ) AS result`;
      const result = rows[0]?.result || { ok: false, reason: "empty_result" };
      return res.status(result.ok ? 200 : result.reason === "busy" ? 429 : 422).json(result);
    }

    if (task === "summarize") {
      const title = String(body.title || "").slice(0, 240);
      const where = String(body.where || "").slice(0, 160);
      const sourceText = String(body.text || "").slice(0, 5000);
      if (title.length < 2 || sourceText.trim().length < 250) return res.status(400).json({ error: "A page title and at least 250 characters of source text are required." });
      const prompt = `You write the short "in a nutshell" for a medical study page.
Page: "${title}" (${where}).
Return ONLY JSON: {"summary":"2 or 3 plain sentences, 55 words at most, no hype, no drug doses","terms":["5 to 7 key terms from the page"]}.
Use only information supported by the source text. Do not invent content.
PAGE TEXT:
"""${sourceText}"""`;
      const result = await askGroqDraft(prompt, { env: aiEnv, timeoutMs: 40000, maxTokens: 900 });
      const match = String(result?.text || "").match(/\{[\s\S]*\}/);
      if (!match) return res.status(500).json({ error: "The AI summary was not valid JSON." });
      let parsed;
      try { parsed = JSON.parse(match[0]); } catch { return res.status(500).json({ error: "The AI summary could not be parsed." }); }
      const summary = String(parsed.summary || "").replace(/\s+/g, " ").trim();
      const terms = (Array.isArray(parsed.terms) ? parsed.terms : []).map((term) => String(term).trim()).filter((term) => term.length >= 3 && term.length <= 40).slice(0, 7);
      if (summary.length < 40 || summary.length > 420 || terms.length < 4 || /\d+\s?(mg|mcg|g)\b/i.test(summary)) return res.status(422).json({ error: "The generated summary did not meet the content checks." });
      return res.status(200).json({ summary, terms });
    }

    if (task === "corpus") {
      const table = String(body.table || "");
      const config = TABLES[table];
      if (!config) return res.status(400).json({ error: "Unsupported corpus table." });
      const limit = Math.max(1, Math.min(100, Number(body.limit) || 50));
      const offset = Math.max(0, Math.min(20000, Number(body.offset) || 0));
      const rows = await getDb().query(
        `SELECT ${config.columns} FROM public.${table} WHERE ${config.where} ORDER BY ${config.order} LIMIT $1 OFFSET $2`,
        [limit, offset],
      );
      return res.status(200).json({ rows });
    }


    if (task === "deep-static") {
      const name = String(body.name || "").slice(0, 180);
      const category = String(body.category || "").slice(0, 100);
      const base = body.base && typeof body.base === "object" ? body.base : null;
      if (name.length < 2 || !base || !Array.isArray(base.sections) || base.sections.length < 3) return res.status(400).json({ error: "A valid topic name and revision page are required." });
      const past = Array.isArray(body.past) ? body.past.slice(0, 12).map(x => String(x).slice(0, 220)) : [];
      const deep = await generateCheckedDeep({ name, category, base, past }, aiEnv, fetch, 240000);
      if (!deepReady(deep) || JSON.stringify(deep).length > 90000) return res.status(422).json({ error: "Deep notes did not pass independent clinical validation." });
      return res.status(200).json({ deep });
    }

    if (task === "check-note") {
      const title = String(body.title || "").slice(0, 240);
      const original = String(body.text || "").slice(0, 18000);
      if (title.length < 2 || original.trim().length < 200) return res.status(400).json({ error: "A note title and at least 200 characters are required." });
      const isThin = value => value.trim().split(/\s+/).filter(Boolean).length < 750 || (value.match(/^#{1,3}\s+/gm) || []).length < 8;
      const applyThin = (result, value) => {
        if (isThin(value)) {
          result.validated = false; result.medium = Number(result.medium || 0) + 1;
          result.issues = [...(result.issues || []), { severity: "medium", where: "overall structure", problem: "This study note is too thin for the comprehensive library standard.", fix: "Expand to at least 8 substantive sections with topic-specific physiology, mechanisms, clinical relevance, investigations, management and pharmacology where relevant." }];
        }
        return result;
      };
      const first = applyThin(await checkContent({ title, kind: "study note", text: original, env: aiEnv, timeoutMs: 45000 }), original);
      let final = first, correctedBody = null, repairStatus = "clean";
      if (!first.validated) {
        const prompt = [
          "You are the medical editor correcting a medical-school learning note for OmpathStudy.",
          "Correct every factual or clinical issue listed below. Preserve every correct original fact, number, unit, drug name, warning, table, diagram, image markdown and link. Do not shorten the note or remove valid teaching content.",
          "Add missing explanations where needed to make the note accurate and understandable. For a thin note, expand it into at least 8 substantive topic-specific sections. Explain relevant physiology, mechanisms, types/classification, clinical features, investigations and interpretation, management, pharmacology, complications and prevention when appropriate.",
          "Use standard accepted medical knowledge only. Never invent statistics, references, local guideline claims or drug doses. If uncertain, qualify or omit. Use British spelling and define specialist terms at first use.",
          "Do not claim a clinician has reviewed the note. Output only the complete corrected Markdown body, without YAML frontmatter or code fences.",
          "NOTE: " + title, "ISSUES:", first.issues.map((x,i)=>(i+1)+". ["+x.severity+"] "+x.where+": "+x.problem+" | Correction: "+x.fix).join("\n"),
          "ORIGINAL NOTE:", original
        ].join("\n\n");
        let draft = { text: "" };
        try { draft = await askGroqDraft(prompt, { env: aiEnv, timeoutMs: 55000, maxTokens: 10000, plain: true }); } catch { repairStatus = "held"; }
        let fixed = String(draft.text || "").replace(/^\x60{3}(?:markdown|md)?\s*/i, "").replace(/\x60{3}\s*$/, "").trim();
        fixed = fixed.replace(/^---[\s\S]*?---\r?\n?/, "");
        if (fixed && fixed.length >= Math.min(500, original.length * 0.65)) {
          final = applyThin(await checkContent({ title, kind: "study note", text: fixed, env: aiEnv, timeoutMs: 45000 }), fixed);
          if (final.validated) { correctedBody = fixed; repairStatus = "auto-repaired"; } else repairStatus = "held";
        } else repairStatus = "held";
      }
      return res.status(200).json({ validated: final.validated, high: final.high, medium: final.medium, issues: final.issues, model: final.model, at: final.at, repairStatus, correctedBody });
    }

    if (task === "review-topic") {
      const slug = String(body.slug || "");
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return res.status(400).json({ error: "Invalid topic slug." });
      const rows = await getDb()`SELECT slug,name,category,content,updated_at,ai_review_status FROM public.topic_pages WHERE slug = ${slug} AND status = 'published' LIMIT 1`;
      const row = rows[0];
      if (!row) return res.status(404).json({ error: "Published topic not found." });
      if (row.ai_review_status === "passed" && isComprehensiveTopicPage(row.content)) {
        return res.status(200).json({ status: "existing", slug });
      }
      const prior = row.content || {};
      const context = JSON.stringify({ priorSummary: prior.summary, priorSections: prior.sections, priorExam: prior.exam }).slice(0, 5000);
      const result = await generateReviewedTopicPage({
        name: row.name, category: row.category || "Medicine", context,
        choices: { level: "year4", setting: "tropical", depth: "full", angles: [] },
      }, { env: aiEnv, maxFixRounds: 1, timeoutMs: 55000 });
      if (!result.page?.medical || result.review?.status !== "passed") return res.status(422).json({ status: "held", slug, reason: "independent_review_failed" });
      const page = { ...result.page, aiReview: { ...(result.page.aiReview || {}), status: "passed", model: result.review.model, rounds: result.review.rounds || 0 } };
      if (!isComprehensiveTopicPage(page) || JSON.stringify(page).length > 60000) {
        return res.status(422).json({ status: "held", slug, reason: "structure_check_failed" });
      }
      const saved = await getDb()`UPDATE public.topic_pages
        SET content = ${JSON.stringify(page)}::jsonb, model = ${page.model || "groq"},
            reviewed = false, updated_at = now(), generator_model = ${page.model || "groq"},
            ai_review_status = 'passed', ai_review_model = ${String(result.review.model || "gemini")},
            ai_reviewed_at = now(), ai_review_fix_rounds = ${Number(result.review.rounds) || 0}
        WHERE slug = ${slug} AND status = 'published' AND date_trunc('milliseconds', updated_at) = ${row.updated_at}::timestamptz
        RETURNING slug`;
      return res.status(200).json({ status: saved.length ? "reviewed" : "conflict", slug });
    }

    if (task === "content-sweep") {
      const room = Math.max(0, Math.min(25, Number(body.room ?? 25) || 0));
      return res.status(200).json(await sweepBatch(getDb(), { kind: String(body.kind || ""), after: String(body.after || ""), dryRun: body.dryRun === true, room }));
    }

    if (task === "deep-topic") {
      const slug = String(body.slug || "");
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return res.status(400).json({ error: "Invalid topic slug." });
      const rows = await getDb()`SELECT slug,name,category,content,updated_at FROM public.topic_pages WHERE slug = ${slug} AND status = 'published' LIMIT 1`;
      const row = rows[0];
      if (!row) return res.status(404).json({ error: "Published topic not found." });
      if (deepReady(row.content?.deep)) return res.status(200).json({ status: "existing", slug });
      const deep = await generateCheckedDeep(
        { name: row.name, category: row.category || "Medicine", base: row.content || {}, past: [] },
        aiEnv, fetch, 240000,
      );
      if (!deepReady(deep) || JSON.stringify(deep).length > 90000) return res.status(422).json({ status: "held", slug, reason: "deep_note_validation_failed" });
      const content = { ...(row.content || {}), deep };
      const saved = await getDb()`UPDATE public.topic_pages
        SET content = ${JSON.stringify(content)}::jsonb, updated_at = now()
        WHERE slug = ${slug} AND status = 'published' AND date_trunc('milliseconds', updated_at) = ${row.updated_at}::timestamptz
        RETURNING slug`;
      return res.status(200).json({ status: saved.length ? "deep_saved" : "conflict", slug });
    }

    if (task === "review-save") {
      const slug = String(body.slug || "");
      const page = body.page;
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return res.status(400).json({ error: "Invalid topic slug." });
      if (!isComprehensiveTopicPage(page) || JSON.stringify(page).length > 60000) {
        return res.status(400).json({ error: "Topic review payload did not pass the required structure checks." });
      }
      const saved = await getDb()`UPDATE public.topic_pages
        SET content = ${JSON.stringify(page)}::jsonb,
            model = ${page.model || "groq"},
            reviewed = false,
            updated_at = now(),
            generator_model = ${page.model || "groq"},
            ai_review_status = 'passed',
            ai_review_model = ${String(body.reviewModel || page.aiReview.model || "gemini")},
            ai_reviewed_at = now(),
            ai_review_fix_rounds = ${Number(body.reviewRounds) || 0}
        WHERE slug = ${slug} AND status = 'published' AND date_trunc('milliseconds', updated_at) = ${body.updatedAt}::timestamptz
        RETURNING slug`;
      return res.status(200).json({ status: saved.length ? "reviewed" : "conflict", slug });
    }

    if (task === "deep-save") {
      const slug = String(body.slug || "");
      const deep = body.deep;
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return res.status(400).json({ error: "Invalid topic slug." });
      if (!deepReady(deep) || JSON.stringify(deep).length > 90000
          || /https?:|www\.|<[a-z/!]|javascript:|onerror\s*=|data:text/i.test(JSON.stringify(deep))) {
        return res.status(400).json({ error: "Deep-note payload did not pass the required structure checks." });
      }
      const rows = await getDb()`SELECT content FROM public.topic_pages
        WHERE slug = ${slug} AND status = 'published' AND date_trunc('milliseconds', updated_at) = ${body.updatedAt}::timestamptz LIMIT 1`;
      const row = rows[0];
      if (!row) return res.status(200).json({ status: "conflict", slug });
      if (deepReady(row.content?.deep)) return res.status(200).json({ status: "existing", slug });
      const content = { ...(row.content || {}), deep };
      const saved = await getDb()`UPDATE public.topic_pages
        SET content = ${JSON.stringify(content)}::jsonb, updated_at = now()
        WHERE slug = ${slug} AND status = 'published' AND date_trunc('milliseconds', updated_at) = ${body.updatedAt}::timestamptz
        RETURNING slug`;
      return res.status(200).json({ status: saved.length ? "deep_saved" : "conflict", slug });
    }

    return res.status(400).json({ error: "Unknown maintenance task." });
  } catch (error) {
    const message = String(error instanceof Error ? error.message : error);
    const detail = message.replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
      .replace(/\b(?:gsk_|AIza|sk-)[A-Za-z0-9_-]{12,}\b/g, "[redacted]").slice(0, 220);
    console.error("[topic-maintenance]", task || "unknown", detail);
    const upstreamStatus = Number(error?.status);
    const status = [408, 425, 429, 500, 502, 503, 504].includes(upstreamStatus) ? 503 : 500; // Cloudflare replaces a 502 with its own page, which hides the reason
    return res.status(status).json({ error: "Topic maintenance could not complete this task.", task: task || "unknown", code: status === 503 || /quota|timed? ?out|timeout|aborted|unavailable|\b429\b/i.test(detail) ? "AI_BUSY" : "TASK_FAILED", detail });
  }
}
