// POST /api/outline-parse { text, year, semester, unit } (admin only): reads a course outline's text with AI and returns its rows as
// { items: [{ week, topic, lecturer, detail }] }. Groq performs curriculum extraction; no clinical content is published by this parser.
import { askGroqDraft } from "../../supabase/functions/_shared/topicAi.js";
import { supabaseAiEnv } from "./supabaseAiEnv.js";
import { isNeonAdmin } from "./neonAdmin.js";


async function askJson(prompt, env) {
  return askGroqDraft(prompt, { env, timeoutMs: 40000, maxTokens: 6000 });
}

const PROMPT = (chunk, ctx) => "You are a careful academic curriculum extraction assistant. Extract explicit curriculum metadata and the teaching outline from the source.\n" + ctx + "\nReturn ONLY JSON: {\"year\":4,\"semester\":2,\"unit\":\"Internal Medicine\",\"course_code\":\"\",\"items\":[{\"week\":\"Week 3\",\"topic\":\"short topic name\",\"lecturer\":\"Dr Name or empty\",\"detail\":\"one short line or empty\"}]}\nRules: year is integer 1-6 only when explicitly stated, else null; semester is integer 1-3 only when explicitly stated, else null; unit is official course name only when supported by source, else empty; course_code only when explicitly present, else empty. Never guess missing metadata. One item per lecture/topic; preserve source wording, shortened without numbering. Week is Week N or range, empty if absent. Never invent lecturers. Skip headings, aims, assessment rules, book lists and page numbers. For a combined document, return only the dominant clearly identified unit or empty if unclear.\nSOURCE:\n\"\"\"\n" + chunk + "\n\"\"\"";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!(await isNeonAdmin(token))) return res.status(403).json({ error: "Admin only." });
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const text = String(body.text ?? "").replace(/\r/g, "").trim();
  if (text.length < 40) return res.status(400).json({ error: "Paste the outline text first." });
  const ctx = `Administrator hints (not authoritative): year ${Number(body.year) || "unspecified"}, semester ${String(body.semester ?? "unspecified").slice(0, 12)}${body.unit ? `, unit ${String(body.unit).slice(0, 80)}` : ""}. Prefer explicit source text.`;
  const env = supabaseAiEnv(req);
  // long outlines are read in pieces so nothing is cut off
  const pieces = []; for (let i = 0; i < Math.min(text.length, 60000); i += 7000) pieces.push(text.slice(i, i + 7500));
  const items = []; const seen = new Set();
  let detected = { year: null, semester: null, unit: "", course_code: "" };
  try {
    for (const piece of pieces) {
      let parsed = null;
      for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
        try {
          const { text: out } = await askJson(PROMPT(piece, ctx), env);
          const m = out.match(/\{[\s\S]*\}/);
          parsed = m ? JSON.parse(m[0]) : null;
        } catch { parsed = null; }
      }
      if (!detected.unit && parsed) detected = { year: Number.isInteger(parsed.year) && parsed.year >= 1 && parsed.year <= 6 ? parsed.year : null, semester: Number.isInteger(parsed.semester) && parsed.semester >= 1 && parsed.semester <= 3 ? parsed.semester : null, unit: String(parsed.unit ?? "").trim().slice(0, 120), course_code: String(parsed.course_code ?? "").trim().slice(0, 40) };
      for (const r of Array.isArray(parsed?.items) ? parsed.items : []) {
        const topic = String(r?.topic ?? "").replace(/\s+/g, " ").trim().slice(0, 140);
        if (topic.length < 3) continue;
        const key = `${r.week}|${topic}`.toLowerCase();
        if (seen.has(key)) continue; seen.add(key);
        items.push({ week: String(r.week ?? "").slice(0, 20), topic, lecturer: String(r.lecturer ?? "").slice(0, 80), detail: String(r.detail ?? "").slice(0, 200) });
      }
    }
  } catch { /* fall through with what was read */ }
  if (!items.length) return res.status(502).json({ error: "The AI could not read this outline. Try again, or paste a cleaner copy." });
  return res.status(200).json({ ...detected, items: items.slice(0, 400) });
}
