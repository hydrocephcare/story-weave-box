import { neon } from "@neondatabase/serverless";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { pickSubject } from "../../supabase/functions/_shared/topicParts.js";
import { askModel, generateReviewedTopicPage } from "../../supabase/functions/_shared/topicAi.js";
import { generateCheckedDeep, checkContent } from "../../supabase/functions/_shared/contentCheck.js";
import { supabaseAiEnv } from "./supabaseAiEnv.js";
import { hardenBatch, weakness } from "../../supabase/functions/_shared/mcqHarden.js";
import { placeNewQuestions } from "../../supabase/functions/_shared/mcqPositions.js";
import { cleanTopicTitle } from "../../supabase/functions/_shared/topicTitle.js";

const AUDIENCE = "ompathstudy-topic-maintenance";
const REPOSITORY = "hydrocephcare/story-weave-box";
const WORKFLOW_REFS = new Set([
  "hydrocephcare/story-weave-box/.github/workflows/topics-daily.yml@refs/heads/main",
  "hydrocephcare/story-weave-box/.github/workflows/zone-daily.yml@refs/heads/main",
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
      && ["push", "schedule", "workflow_dispatch"].includes(String(payload.event_name));
  } catch {
    return false;
  }
}


function cleanStudyNote(value) {
  return String(value || "").replace(/\r\n/g, "\n").replace(/!\[[^\]]*\]\([^)]*\)/g, "").slice(0, 12000);
}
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
async function generateNoteMcqs(article, env, count=24, avoid=[]) {
  const text=cleanStudyNote(article.content);
  const prompt=`Write exactly ${count} challenging single-best-answer MCQs for medical students from this study note.
At least two thirds should be short clinical vignettes. Each question must have exactly four plausible options, one best answer, a 0-based correct_answer index, and a concise explanation.
Do not use all/none of the above. Do not make the correct option conspicuously longer. Use only supported facts; never invent doses or diagnostic criteria.
Return ONLY a JSON array of objects: {"question":"...","options":["...","...","...","..."],"correct_answer":0,"explanation":"..."}.
TOPIC: ${article.title} | ${article.category}
AVOID REPEATING: ${avoid.slice(0,30).map(q=>String(q).slice(0,120)).join("\n")}
SOURCE NOTE:
${text}`;
  const draft=await askModel(prompt,{env,plain:true,timeoutMs:55000,maxTokens:6500});
  let questions=parseNoteMcqs(draft.text);
  if(questions.length<Math.max(8,Math.floor(count*0.55)))throw new Error("MCQ generation returned too few valid questions.");
  const weak=questions.map((q,i)=>weakness(q).some(w=>w!=="recall")?i:-1).filter(i=>i>=0).slice(0,8);
  if(weak.length){try{const fixed=await hardenBatch(env,weak.map(i=>questions[i]),{subject:article.title+" ("+article.category+")"});weak.forEach((i,k)=>{if(fixed[k])questions[i]={...fixed[k]};});}catch{}}
  questions=placeNewQuestions(dedupeNoteMcqs(questions,avoid));
  const review=await checkContent({title:article.title,kind:"medical multiple-choice questions",text:JSON.stringify(questions),env,timeoutMs:45000});
  if(!review.validated)throw new Error("MCQs failed independent medical review: "+(review.issues||[]).slice(0,3).map(x=>x.problem).join("; "));
  return {questions,review};
}
async function generateNoteFlashcards(article, env) {
  const text=cleanStudyNote(article.content).slice(0,10000);
  const count=Math.max(10,Math.min(22,Math.round(text.length/450)));
  const prompt=`Create ${count} high-yield revision flashcards for medical students from this study note.
Each card covers one distinct angle: definition, causes, pathophysiology, clinical features, classification, investigations, differentials, management/pharmacology, complications, ward-round points, prognosis or prevention. Use only angles supported by the note.
Each answer is 35–60 words: a direct answer, then 3–4 short explanatory lines, and a final Related line. Do not repeat facts across cards. No invented doses or criteria.
Return ONLY JSON array: [{"question":"...","answer":"..."}].
TOPIC: ${article.title} | ${article.category}
SOURCE NOTE:
${text}`;
  const draft=await askModel(prompt,{env,plain:true,timeoutMs:55000,maxTokens:7000});
  const cards=parseNoteCards(draft.text);
  if(cards.length<8)throw new Error("Flashcard generation returned too few distinct usable cards.");
  return cards;
}
