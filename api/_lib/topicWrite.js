import { neon } from "@neondatabase/serverless";
import { generateReviewedTopicPage } from "../../supabase/functions/_shared/topicAi.js";

const AI_URL = "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai";
const AI_PUBLISHABLE_KEY = "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP";
const databaseUrl = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
let database;
const getDb = () => {
  if (!databaseUrl) throw new Error("Server-side Neon DATABASE_URL is not configured.");
  database ||= neon(databaseUrl);
  return database;
};
const hits = new Map();
const LIMIT = 30;
const GUEST_HOURLY_LIMIT = 5;
const GUEST_DAILY_LIMIT = 15;

function bearer(req) {
  return String(req.headers["x-neon-authorization"] || req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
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
    || /<[a-z/!]/i.test(serial) || /(?:onerror|onload)\s*=/i.test(serial));
}
function safeDeep(deep) {
  return Boolean(deep && typeof deep === "object" && Array.isArray(deep.sections)
    && deep.sections.length >= 4 && Array.isArray(deep.exam) && deep.exam.length >= 6
    && JSON.stringify(deep).length <= 90000
    && !/(https?:|www\.|<[a-z/!]|javascript:|onerror\s*=|data:text)/i.test(JSON.stringify(deep)));
}

async function generateGuestTopic({ slug, name, category, context, choices, ip }) {
  const existing = await getDb()`SELECT status, content, updated_at, name FROM public.topic_pages WHERE slug = ${slug} LIMIT 1`;
  const row = existing[0];
  if (row?.status === "published" && safeTopicPage(row.content)) {
    return { status: 200, data: { status: "published", page: row.content, saved: true, slug, name: row.name || name, existing: true } };
  }
  if (row?.status === "rejected") return { status: 404, data: { status: "rejected" } };
  const age = row ? Date.now() - Date.parse(row.updated_at || 0) : Infinity;
  if (row?.status === "generating" && age < 3 * 60_000) return { status: 202, data: { status: "generating", slug, name } };
  if (row?.status === "failed" && age < 45_000) return { status: 503, data: { status: "busy", retryAfterMs: 5000 } };

  // Only new anonymous generation consumes the per-IP allowance; cached public topics stay freely readable.
  const now = Date.now();
  const mine = (hits.get(ip) || []).filter((t) => now - t < 86_400_000);
  const hourly = mine.filter((t) => now - t < 3_600_000).length;
  if (hourly >= GUEST_HOURLY_LIMIT || mine.length >= GUEST_DAILY_LIMIT) {
    return { status: 429, data: { status: "busy", retryAfterMs: 3_600_000 } };
  }
  hits.set(ip, [...mine, now]);
  if (hits.size > 5000) hits.clear();

  const cap = Number(process.env.TOPIC_AI_DAILY_CAP || 60);
  const count = await getDb()`SELECT count(*)::int AS total FROM public.topic_pages WHERE created_at >= now() - interval '24 hours'`;
  if (Number(count[0]?.total || 0) >= cap) return { status: 429, data: { status: "busy", reason: "daily_topic_cap" } };

  const claimed = await getDb()`INSERT INTO public.topic_pages (slug, name, category, status, updated_at)
    VALUES (${slug}, ${name}, ${category || null}, 'generating', now())
    ON CONFLICT (slug) DO UPDATE
      SET name = EXCLUDED.name, category = EXCLUDED.category, status = 'generating', updated_at = now()
      WHERE topic_pages.status <> 'published'
        AND (topic_pages.status <> 'generating' OR topic_pages.updated_at < now() - interval '3 minutes')
    RETURNING slug`;
  if (!claimed.length) return { status: 202, data: { status: "generating", slug, name } };

  try {
    const env = { ...process.env };
    // Guest requests use Cloudflare's server-side provider keys and the same
    // Groq-generation/Gemini-review pipeline, without requiring a user JWT.
    delete env.OMPATH_SUPABASE_AI_URL;
    delete env.OMPATH_SUPABASE_AI_TOKEN;
    delete env.OMPATH_SUPABASE_AI_AUTH_KIND;
    delete env.OMPATH_SUPABASE_AI_PUBLISHABLE_KEY;
    const generated = await generateReviewedTopicPage(
      { name, category, context: String(context || "").slice(0, 3000), choices },
      { env, fetchImpl: fetch, timeoutMs: 85000 },
    );
    if (!generated?.page?.medical) {
      await getDb()`UPDATE public.topic_pages SET status = 'rejected', updated_at = now() WHERE slug = ${slug} AND status = 'generating'`;
      return { status: 404, data: { status: "rejected" } };
    }
    return { status: 200, data: { status: "generated", page: generated.page } };
  } catch (error) {
    console.error("[topic-write] Guest topic generation failed:", String(error?.message || error).slice(0, 180));
    try { await getDb()`UPDATE public.topic_pages SET status = 'failed', updated_at = now() WHERE slug = ${slug} AND status = 'generating'`; } catch { /* retain the original provider error */ }
    return { status: 503, data: { status: "busy", retryAfterMs: 5000 } };
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ status: "invalid" });
  const token = bearer(req);
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const name = String(body.name ?? "").trim();
  if (name.length < 3 || name.length > 100) return res.status(400).json({ status: "invalid" });

  const deepMode = body.mode === "deep";
  if (!token && deepMode) return res.status(401).json({ status: "rejected", reason: "login_required" });
  const slug = String(body.slug || body.keepSlug || "").trim() || name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return res.status(400).json({ status: "invalid" });

  const ip = String(req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (token) {
    const now = Date.now();
    const mine = (hits.get(ip) || []).filter((t) => now - t < 86_400_000);
    const hourly = mine.filter((t) => now - t < 3_600_000).length;
    if (hourly >= LIMIT) return res.status(429).json({ status: "busy", retryAfterMs: 3_600_000 });
    hits.set(ip, [...mine, now]);
    if (hits.size > 5000) hits.clear();
  }

  const category = String(body.category ?? "").slice(0, 60);
  const payload = deepMode
    ? { task: "deep", name, category, base: body.base && typeof body.base === "object" ? body.base : {},
        past: (Array.isArray(body.past) ? body.past : []).map((x) => String(x).slice(0, 240)).slice(0, 12), slug }
    : { task: "topic", name, category, context: String(body.context ?? "").slice(0, 3000),
        choices: body.choices && typeof body.choices === "object" ? body.choices : undefined };

  const result = token
    ? await invokeGateway(token, payload, 90000)
    : await generateGuestTopic({ slug, name, category, context: body.context, choices: payload.choices, ip });
  if (result.status < 200 || result.status >= 300) return res.status(result.status).json(result.data);
  const data = result.data || {};
  // Another request may already be generating this topic. Preserve the 202
  // response so the browser can poll instead of treating it as validation failure.
  if (result.status === 202 || data.status === "generating") {
    return res.status(202).json({ status: "generating", slug: data.slug || slug, name: data.name || name });
  }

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
      if (!token) await getDb()`UPDATE public.topic_pages SET status = 'failed', updated_at = now() WHERE slug = ${slug} AND status = 'generating'`;
      return res.status(502).json({ status: "failed", reason: "topic_validation" });
    }
    const rows = await getDb()`SELECT public.publish_topic_page(
      ${slug}, ${name.slice(0, 80)}, ${category}, ${JSON.stringify(data.page)}::jsonb, ${String(data.page.model || "groq").slice(0, 60)}
    ) AS result`;
    const saved = rows[0]?.result;
    if (!saved?.ok) {
      if (!token) await getDb()`UPDATE public.topic_pages SET status = 'failed', updated_at = now() WHERE slug = ${slug} AND status = 'generating'`;
      return res.status(saved?.reason === "busy" ? 429 : 502).json({ status: "failed", reason: saved?.reason || "persistence" });
    }
    return res.status(200).json({ status: "published", page: data.page, saved: true, slug, name, quota: data.quota, existing: saved.existing === true });
  } catch (error) {
    console.error("[topic-write] Neon persistence failed:", String(error?.message || error).slice(0, 220));
    if (!token) await getDb()`UPDATE public.topic_pages SET status = 'failed', updated_at = now() WHERE slug = ${slug} AND status = 'generating'`.catch(() => {});
    return res.status(503).json({ status: "failed", reason: "persistence_unavailable" });
  }
}
