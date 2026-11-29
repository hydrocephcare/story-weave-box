import { neon } from "@neondatabase/serverless";
import { validName, slugOf } from "../../supabase/functions/_shared/topicAi.js";
import { pickSubject } from "../../supabase/functions/_shared/topicParts.js";
import { supabaseAiEnv } from "./supabaseAiEnv.js";

const ALLOWED_ORIGINS = new Set([
  "https://www.ompathstudy.com",
  "https://ompathstudy.com",
]);
const DAILY_CAP = Math.max(10, Math.min(300, Number(process.env.TOPIC_PUBLIC_DAILY_CAP) || 150));
const HOURLY_IP_LIMIT = Math.max(1, Math.min(20, Number(process.env.TOPIC_PUBLIC_HOURLY_LIMIT) || 5));

let database;
function getDb() {
  const url = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!url) throw new Error("Server-side Neon DATABASE_URL is not configured.");
  database ||= neon(url);
  return database;
}

function send(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

function requestIp(req) {
  return String(req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"] || "")
    .split(",")[0].trim() || "unknown";
}

async function hashClient(ip) {
  const salt = String(process.env.TOPIC_SUBMISSION_SALT || process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || "ompath-topic-submission");
  const bytes = new TextEncoder().encode(salt + ":" + ip);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function parseBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body || "{}"); } catch { return null; }
  }
  return {};
}

async function markStatus(sql, slug, status) {
  await sql`UPDATE public.topic_pages
    SET status = ${status}, updated_at = now()
    WHERE slug = ${slug} AND status <> 'published'`;
}

/**
 * Public topic-page submission. A visitor may request a medical topic without
 * an account or Premium entitlement. The server rate-limits requests, Groq
 * drafts, Gemini independently reviews, and only a passed page is published
 * to Neon. Existing published pages are returned without consuming a request.
 */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return send(res, 405, { status: "invalid", error: "POST only" });
  }

  const origin = String(req.headers.origin || "");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return send(res, 403, { status: "forbidden" });

  const body = parseBody(req);
  if (!body) return send(res, 400, { status: "invalid", error: "Malformed JSON body." });

  const name = String(body.name || "").trim().replace(/\s+/g, " ");
  if (!validName(name)) return send(res, 400, { status: "invalid", error: "Enter a valid medical topic name." });

  const category = String(body.category || "").trim().slice(0, 60);
  const context = String(body.context || "").trim().slice(0, 3000);
  const slug = slugOf(name);
  if (!slug || slug.length > 80) return send(res, 400, { status: "invalid" });

  let sql;
  try { sql = getDb(); }
  catch (error) {
    console.error("[topic-submit] Neon is not configured:", String(error?.message || error).slice(0, 180));
    return send(res, 503, { status: "unavailable" });
  }

  try {
    const existingRows = await sql`SELECT slug, name, category, status, content, updated_at
      FROM public.topic_pages WHERE slug = ${slug} LIMIT 1`;
    const existing = existingRows[0];
    if (existing?.status === "published" && existing.content) {
      return send(res, 200, { status: "published", saved: true, existing: true, slug, name, page: existing.content });
    }
    if (existing?.status === "rejected") {
      return send(res, 422, { status: "rejected", existing: true, slug, name });
    }
    if (existing?.status === "generating" && Date.now() - new Date(existing.updated_at).getTime() < 3 * 60_000) {
      return send(res, 202, { status: "generating", slug, name });
    }
    if (existing?.status === "failed" && Date.now() - new Date(existing.updated_at).getTime() < 10 * 60_000) {
      return send(res, 503, { status: "busy" });
    }

    const clientHash = await hashClient(requestIp(req));
    const limitRows = await sql`SELECT public.consume_public_topic_submission(${clientHash}, ${HOURLY_IP_LIMIT}) AS result`;
    const limit = limitRows[0]?.result;
    if (!limit?.allowed) return send(res, 429, { status: "busy", reason: "rate_limited" });

    const dailyRows = await sql`SELECT count(*)::int AS count
      FROM public.topic_pages WHERE created_at > now() - interval '1 day'`;
    if (Number(dailyRows[0]?.count || 0) >= DAILY_CAP) {
      return send(res, 429, { status: "busy", reason: "daily_cap" });
    }

    const reserved = await sql`INSERT INTO public.topic_pages
        (slug, name, category, status, updated_at)
      VALUES (${slug}, ${name}, ${category || null}, 'generating', now())
      ON CONFLICT (slug) DO UPDATE
        SET name = EXCLUDED.name,
            category = EXCLUDED.category,
            status = 'generating',
            updated_at = now()
        WHERE public.topic_pages.status <> 'published'
          AND (public.topic_pages.status <> 'generating'
            OR public.topic_pages.updated_at < now() - interval '3 minutes')
          AND (public.topic_pages.status <> 'failed'
            OR public.topic_pages.updated_at < now() - interval '10 minutes')
      RETURNING slug`;

    if (!reserved.length) {
      const latestRows = await sql`SELECT status, content FROM public.topic_pages WHERE slug = ${slug} LIMIT 1`;
      const latest = latestRows[0];
      if (latest?.status === "published" && latest.content) {
        return send(res, 200, { status: "published", saved: true, existing: true, slug, name, page: latest.content });
      }
      return send(res, 202, { status: "generating", slug, name });
    }

    try {
      const ai = supabaseAiEnv(req);
      const aiResponse = await fetch(ai.OMPATH_SUPABASE_AI_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: ai.OMPATH_SUPABASE_AI_PUBLISHABLE_KEY,
          "x-topic-client-ip": requestIp(req),
        },
        body: JSON.stringify({
          task: "public_topic",
          name,
          category,
          context,
          choices: body.choices && typeof body.choices === "object" ? body.choices : undefined,
        }),
        signal: AbortSignal.timeout(82_000),
      });
      const generated = await aiResponse.json().catch(() => ({}));
      if (!aiResponse.ok || generated?.status !== "generated") {
        const reason = generated?.status || generated?.error || "ai_generation_failed";
        await markStatus(sql, slug, "failed");
        return send(res, aiResponse.status === 429 ? 429 : 502, { status: aiResponse.status === 429 ? "busy" : "failed", reason });
      }
      const draft = generated?.page;
      if (!draft || draft.medical !== true) {
        await markStatus(sql, slug, "rejected");
        return send(res, 422, { status: "rejected" });
      }
      const page = { ...draft, subject: pickSubject(draft.subject, name + " " + category) };
      if (page.aiReview?.status !== "passed" || !String(page.aiReview?.model || "").trim()
        || !Array.isArray(page.sections) || page.sections.length < 9
        || !Array.isArray(page.exam) || page.exam.length < 8
        || String(page.summary || "").length < 100
        || JSON.stringify(page).length > 60_000) {
        await markStatus(sql, slug, "failed");
        return send(res, 422, { status: "failed", reason: "review_or_structure" });
      }

      const publishRows = await sql`SELECT public.publish_topic_page_system(
        ${slug}, ${name}, ${category}, ${JSON.stringify(page)}::jsonb, ${page.model || "groq"}
      ) AS result`;
      const published = publishRows[0]?.result || { ok: false, reason: "empty_result" };
      if (!published.ok) {
        await markStatus(sql, slug, published.reason === "busy" ? "failed" : "failed");
        return send(res, published.reason === "busy" ? 429 : 422, { status: published.reason === "busy" ? "busy" : "failed", reason: published.reason });
      }

      return send(res, 200, { status: "published", saved: true, slug, name, page });
    } catch (error) {
      console.error("[topic-submit] Generation or publication failed:", String(error?.message || error).slice(0, 240));
      await markStatus(sql, slug, "failed").catch(() => undefined);
      return send(res, 502, { status: "failed" });
    }
  } catch (error) {
    console.error("[topic-submit] Request failed:", String(error?.message || error).slice(0, 240));
    return send(res, 503, { status: "unavailable" });
  }
}
