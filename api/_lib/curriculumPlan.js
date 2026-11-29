import { neon } from "@neondatabase/serverless";
import { createHash } from "node:crypto";
import { askJson } from "./llm.js";
import { verifyNeonToken, isNeonAdmin } from "./neonAdmin.js";

const clean = (v) => String(v ?? "").replace(/\\s+/g, " ").trim();
const includesEvidence = (source, quote) => {
  const normalize = (v) => clean(v).toLowerCase().replace(/[“”‘’]/g, "'");
  return Boolean(quote && normalize(source).includes(normalize(quote)));
};

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const token = String(req.headers.authorization || "").replace(/^Bearer\\s+/i, "").trim();
  if (!token || !(await isNeonAdmin(token))) return res.status(403).json({ error: "Administrators only." });
  const user = await verifyNeonToken(token);\n  if (!user) return res.status(403).json({ error: "Your administrator session could not be verified." });\n  if (!user) return res.status(403).json({ error: "Your administrator session could not be verified." });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const year = Number(body.year), semester = Number(body.semester);
  const source = String(body.source || "").trim();
  if (!Number.isInteger(year) || year < 1 || year > 6 || !Number.isInteger(semester) || semester < 1 || semester > 4)
    return res.status(400).json({ error: "Choose a valid academic year and semester." });
  if (source.length < 150 || source.length > 180000)
    return res.status(400).json({ error: "Attach the official timetable or course outline (150–180,000 characters). I will not invent curriculum details." });
  const prompt = [
    { role: "system", content: `You are an academic curriculum extraction assistant for a medical school. Extract ONLY facts explicitly supported by the supplied official source. Never infer, invent, rename, merge or supplement units, teaching weeks or syllabus topics. Return JSON only: {\"title\":string,\"academic_year\":number,\"semester_number\":number,\"units\":[{\"name\":string,\"course_code\":string|null,\"teaching_weeks\":[{\"week\":number|null,\"date_range\":string|null,\"topics\":[{\"title\":string,\"evidence\":string}]}],\"evidence\":string}],\"notes\":[string],\"unresolved\":[string]}. Include exact short evidence quotations copied from the source for every unit and every topic. Use empty arrays when the source does not state details. Keep original spelling and names. Target Year ${year}, Semester ${semester}. Do not include other years or semesters unless needed to explain a conflict.` },
    { role: "user", content: `Extract the curriculum plan from this source:\\n\\n${source.slice(0, 180000)}` },
  ];
  const generated = await askJson(prompt, { prefer: "gemini", temperature: 0.1, maxTokens: 7000, timeoutMs: 65000 });
  if (generated.error) return res.status(502).json({ error: generated.error });
  let plan;
  try { plan = JSON.parse(String(generated.text).replace(/^\`\`\`(?:json)?|\`\`\`$/gm, "").trim()); }
  catch { return res.status(502).json({ error: "The curriculum extractor returned an invalid structure. No plan was saved." }); }
  if (!Array.isArray(plan.units) || !plan.units.length || plan.units.length > 40 || !Array.isArray(plan.notes) || !Array.isArray(plan.unresolved))
    return res.status(422).json({ error: "The source did not produce a valid unit list. No plan was saved." });
  if (Number(plan.academic_year) !== year || Number(plan.semester_number) !== semester) return res.status(422).json({ error: "The extracted plan does not match the requested year and semester. No plan was saved." });\n  if (Number(plan.academic_year) !== year || Number(plan.semester_number) !== semester) return res.status(422).json({ error: "The extracted plan does not match the requested year and semester. No plan was saved." });\n  const problems = [];
  for (const unit of plan.units) {
    if (!clean(unit.name) || !includesEvidence(source, unit.evidence)) problems.push(`Unit evidence missing or not found in source: ${clean(unit.name) || "unnamed"}`);
    if (!Array.isArray(unit.teaching_weeks)) { problems.push(`Invalid teaching weeks for ${clean(unit.name)}`); continue; }
    for (const week of unit.teaching_weeks) for (const topic of (Array.isArray(week.topics) ? week.topics : [])) {
      if (!clean(topic.title) || !includesEvidence(source, topic.evidence)) problems.push(`Topic evidence missing or not found: ${clean(topic.title) || "unnamed"}`);
    }
  }
  if (problems.length) return res.status(422).json({ error: "Evidence validation failed. No plan was saved.", details: problems.slice(0, 8) });
  const url = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!url) return res.status(503).json({ error: "Neon database connection is not configured." });
  const db = neon(url);
  const digest = createHash("sha256").update(source).digest("hex");
  const title = clean(plan.title) || `Year ${year} · Semester ${semester} curriculum proposal`;
  const rows = await db`INSERT INTO public.admin_curriculum_plans (academic_year, semester_number, title, source_text, source_sha256, plan, created_by) VALUES (${year}, ${semester}, ${title}, ${source}, ${digest}, ${JSON.stringify(plan)}::jsonb, ${user.id}) RETURNING id, academic_year, semester_number, title, status, created_at`;
  return res.status(200).json({ proposal: rows[0], plan });
}
