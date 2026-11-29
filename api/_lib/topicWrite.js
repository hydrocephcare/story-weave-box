import { neon } from "@neondatabase/serverless";
import { createRemoteJWKSet, jwtVerify } from "jose";

const AI_URL = "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai";
const AI_PUBLISHABLE_KEY = "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP";
const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
const jwks = jwksUrl ? createRemoteJWKSet(new URL(jwksUrl)) : null;
const databaseUrl = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
let database;
const getDb = () => {
  if (!databaseUrl) throw new Error("Server-side Neon DATABASE_URL is not configured.");
  database ||= neon(databaseUrl);
  return database;
};
const hits = new Map();
const LIMIT = 30;

function bearer(req) {
  return String(req.headers["x-neon-authorization"] || req.headers.authorization || "").replace(/^Bearer\\s+/i, "").trim();
}
async function verifyUserToken(token) {
  if (!token || !jwks) return false;
  try {
    const { payload } = await jwtVerify(token, jwks);
    return Boolean(payload.sub && /^[0-9a-f-]{36}$/i.test(String(payload.sub)));
  } catch { return false; }
}
async function invokeGateway(token, payload, timeoutMs = 90000) {
  try {
    const response = await fetch(AI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: AI_PUBLISHABLE_KEY,
        authorization: `Bearer ${token}`,
        "x-neon-authorization": token,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await response.json().catch(() => ({}));
    return { status: response.status, data };
  } catch (error) {
    console.error("[topic-write] AI gateway unavailable:", String(error?.message || error).slice(0, 180));
    return { status: 503, data: { status: "busy", reason: "ai_gateway_unavailable" } };
  }
}
function safeTopicPage(page) {
  if (!page || typeof page !== "object" || page.medical !== true || page.aiReview?.status !== "passed"
    || !String(page.aiReview?.model || "").trim() || !Array.isArray(page.sections) || page.sections.length < 3
    || !Array.isArray(page.exam) || page.exam.length < 8 || String(page.summary || "").length < 100
    || JSON.stringify(page).length > 60000) return false;
  const serial = JSON.stringify(page);
  return !(/https?:|javascript:|data:text/i.test(serial) || serial.toLowerCase().includes("www.")
    || /<[a-z/!]/i.test(serial) || /(?:onerror|onload)\\s*=/i.test(serial));
}
function safeDeep(deep) {
  return Boolean(deep && typeof deep === "object" && Array.isArray(deep.sections)
    && deep.sections.length >= 4 && Array.isArray(deep.exam) && deep.exam.length >= 6
    && JSON.stringify(deep).length <= 90000
    && !/(https?:|www\\.|<[a-z/!]|javascript:|onerror\\s*=|data:text)/i.test(JSON.stringify(deep)));
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ status: "invalid" });
  const token = bearer(req);
  if (!(await verifyUserToken(token))) return res.status(401).json({ status: "rejected", reason: "login_required" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const name = String(body.name ?? "").trim();
  if (name.length < 3 || name.length > 100) return res.status(400).json({ status: "invalid" });

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  const now = Date.now();
  const mine = (hits.get(ip) || []).filter((t) => now - t < 3_600_000);
  if (mine.length >= LIMIT) return res.status(429).json({ status: "busy" });
  hits.set(ip, [...mine, now]);
  if (hits.size > 5000) hits.clear();

  const deepMode = body.mode === "deep";
  const slug = String(body.slug || body.keepSlug || "").trim() || name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return res.status(400).json({ status: "invalid" });

  const payload = deepMode
    ? { task: "deep", name, category: String(body.category ?? "").slice(0, 60),
        base: body.base && typeof body.base === "object" ? body.base : {},
        past: (Array.isArray(body.past) ? body.past : []).map((x) => String(x).slice(0, 240)).slice(0, 12), slug }
    : { task: "topic", name, category: String(body.category ?? "").slice(0, 60),
        context: String(body.context ?? "").slice(0, 3000),
        choices: body.choices && typeof body.choices === "object" ? body.choices : undefined };

  const result = await invokeGateway(token, payload, 90000);
  if (result.status < 200 || result.status >= 300) return res.status(result.status).json(result.data);
  const data = result.data || {};

  try {
    if (deepMode) {
      if (data.status === "published" && data.saved) return res.status(200).json(data);
      if (data.status !== "generated" || !safeDeep(data.deep)) return res.status(502).json({ status: "failed", reason: "deep_validation" });
      const rows = await getDb()`SELECT public.save_topic_deep(
        ${slug}, ${name}, ${String(body.category ?? "").slice(0, 60)}, ${JSON.stringify(body.base || {})}::jsonb,
        ${JSON.stringify(data.deep)}::jsonb
      ) AS result`;
      const saved = rows[0]?.result;
      if (!saved?.ok) return res.status(502).json({ status: "failed", reason: saved?.reason || "persistence" });
      return res.status(200).json({ status: "published", deep: data.deep, saved: true, slug, name, quota: data.quota });
    }

    if (data.status === "published" && data.saved) return res.status(200).json(data);
    if (data.status !== "generated" || !safeTopicPage(data.page)) {
      return res.status(502).json({ status: "failed", reason: "topic_validation" });
    }
    const category = String(body.category ?? "").slice(0, 60);
    const rows = await getDb()`SELECT public.publish_topic_page(
      ${slug}, ${name.slice(0, 80)}, ${category}, ${JSON.stringify(data.page)}::jsonb, ${String(data.page.model || "groq").slice(0, 60)}
    ) AS result`;
    const saved = rows[0]?.result;
    if (!saved?.ok) return res.status(saved?.reason === "busy" ? 429 : 502).json({ status: "failed", reason: saved?.reason || "persistence" });
    return res.status(200).json({ status: "published", page: data.page, saved: true, slug, name, quota: data.quota, existing: saved.existing === true });
  } catch (error) {
    console.error("[topic-write] Neon persistence failed:", String(error?.message || error).slice(0, 220));
    return res.status(503).json({ status: "failed", reason: "persistence_unavailable" });
  }
}
