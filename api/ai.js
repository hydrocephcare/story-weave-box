// All the site's AI endpoints in one serverless function (the Hobby plan allows twelve functions in total).
// Cloudflare Pages Functions route these tasks to this shared handler; no Vercel rewrites or runtime are used.
import chat from "./_lib/aiChat.js";
import topic from "./_lib/topicWrite.js";
import outline from "./_lib/outlineParse.js";
import study from "./_lib/pageStudy.js";
import polish from "./_lib/blogPolish.js";
import { draft, health } from "./_lib/aiDraft.js";
import agent from "./_lib/adminAgent.js";
import seo from "./_lib/adminSeo.js";
import write from "./_lib/adminWrite.js";
import transcribe from "./_lib/transcribe.js";
import assist from "./_lib/storyAssist.js";
import polishConfig from "./_lib/polishConfig.js";
import runtimeHealth from "./_lib/runtimeHealth.js";
import curriculumPlan from "./_lib/curriculumPlan.js";
import curriculumPlans from "./_lib/curriculumPlans.js";
import generateExam from "./_lib/generateExam.js";
import spotExam from "./_lib/spotExam.js";

const TASKS = { chat, topic, outline, study, polish, polishConfig, runtimeHealth, draft, health, agent, seo, write, transcribe, assist, curriculumPlan, curriculumPlans, generateExam, spotExam };

export default async function handler(req, res) {
  const origin = String(req.headers.origin || "");
  if (origin === "https://stories.ompathstudy.com") {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  const task = String(Array.isArray(req.query?.task) ? req.query.task[0] : req.query?.task ?? "");
  const fn = TASKS[task];
  if (!fn) return res.status(404).json({ error: "unknown task" });
  return fn(req, res);
}
