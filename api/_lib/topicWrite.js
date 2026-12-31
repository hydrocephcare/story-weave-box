import { neon } from "@neondatabase/serverless";
import { writtenAlready } from "./sameTopic.js";
import { coveredBy } from "../../src/health/covered.js";
import { isComprehensiveTopicPage } from "../../src/lib/topicQuality.js";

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

const OPEN_IMAGE_LICENCE = /^(cc[- ]|cc0|public domain|pd|attribution|gfdl)/i;
const CLINICAL_IMAGE = /x-?ray|radiograph|ct\b|mri|scan|ultrasound|histolog|patholog|microscop|stain|biopsy|specimen|anatom|diagram|illustration|lesion|rash|clinical|patient|disease|syndrome|infection|pneumonia|bronchopneumonia|consolidation|infiltrate|bronchiolitis|emphysema|asthma|copd|tuberculosis|malaria|tumou?r|cancer|lung|heart|liver|kidney|brain|blood|cell|bacteri|virus|parasite|drug|ecg|ekg|angiogra|endoscop|gross/i;
const stripMetadata = (value) => String(value || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&#039;|&quot;/g, "'").replace(/\s+/g, " ").trim().slice(0, 180);

/** Resolve open-licence Commons images before a newly generated topic page is saved. */
async function findTopicVisuals(name) {
  try {
    const api = "https://commons.wikimedia.org/w/api.php";
    const search = new URLSearchParams({ action: "query", format: "json", origin: "*", list: "search", srnamespace: "6", srsearch: name + " medical", srlimit: "24" });
    const foundResponse = await fetch(api + "?" + search, { signal: AbortSignal.timeout(2500), headers: { "User-Agent": "OmpathStudy/1.0 (https://ompathstudy.com)" } });
    if (!foundResponse.ok) return [];
    const found = await foundResponse.json();
    const titles = (found?.query?.search || []).map((item) => item.title).filter((title) => !/logo|icon|flag|map|poster|cover|book|journal|group|building|portrait|military/i.test(title)).slice(0, 24);
    if (!titles.length) return [];
    const infoQuery = new URLSearchParams({ action: "query", format: "json", origin: "*", titles: titles.join("|"), prop: "imageinfo", iiprop: "url|extmetadata|size|mime", iiurlwidth: "900", iiextmetadatafilter: "LicenseShortName|Artist|ImageDescription" });
    const infoResponse = await fetch(api + "?" + infoQuery, { signal: AbortSignal.timeout(3500) });
    if (!infoResponse.ok) return [];
    const info = await infoResponse.json();
    const visuals = [];
    const seen = new Set();
    for (const file of Object.values(info?.query?.pages || {})) {
      const image = file?.imageinfo?.[0];
      if (!image || !/^image\/(jpeg|png|svg\+xml)$/i.test(image.mime || "") || image.width < 300 || image.height < 200) continue;
      const licence = stripMetadata(image.extmetadata?.LicenseShortName?.value);
      if (!OPEN_IMAGE_LICENCE.test(licence)) continue;
      const title = stripMetadata(image.extmetadata?.ImageDescription?.value) || String(file.title || "").replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ");
      if (!CLINICAL_IMAGE.test(title + " " + file.title) || /army|navy|military|ceremony|building|campus|staff|team|portrait/i.test(title + " " + file.title)) continue;
      // Commons now hands out thumbnails from thumb.wikimedia.org with tracking parameters; the same file lives on the old address.
      const u = String(image.thumburl || image.url).replace("https://thumb.wikimedia.org", "https://upload.wikimedia.org").split("?")[0];
      const full = String(image.url).split("?")[0];
      const page = image.descriptionurl;
      try {
        if (new URL(u).protocol !== "https:" || new URL(u).hostname !== "upload.wikimedia.org" || new URL(full).protocol !== "https:" || new URL(full).hostname !== "upload.wikimedia.org" || new URL(page).protocol !== "https:" || new URL(page).hostname !== "commons.wikimedia.org") continue;
      } catch { continue; }
      if (seen.has(full)) continue;
      seen.add(full);
      visuals.push({ u, full, title, credit: stripMetadata(image.extmetadata?.Artist?.value) || "Creator not listed", licence, page });
      if (visuals.length >= 13) break;
    }
    return visuals;
  } catch {
    // Image lookup is additive: a Commons outage must never prevent a valid topic from publishing.
    return [];
  }
}

function safeTopicVisuals(visuals) {
  if (visuals === undefined) return true;
  if (!Array.isArray(visuals) || visuals.length > 13) return false;
  return visuals.every((image) => {
    if (!image || typeof image !== "object"
      || Object.keys(image).some((key) => !["u", "full", "title", "credit", "licence", "page"].includes(key))
      || !String(image.title || "").trim() || String(image.title).length > 180
      || !String(image.credit || "").trim() || String(image.credit).length > 100
      || !OPEN_IMAGE_LICENCE.test(String(image.licence || ""))) return false;
    try {
      const thumb = new URL(image.u), full = new URL(image.full), page = new URL(image.page);
      return thumb.protocol === "https:" && thumb.hostname === "upload.wikimedia.org"
        && full.protocol === "https:" && full.hostname === "upload.wikimedia.org"
        && page.protocol === "https:" && page.hostname === "commons.wikimedia.org";
    } catch { return false; }
  });
}

function bearer(req) {
  return String(req.headers["x-neon-authorization"] || req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
}
/** Reads the gateway's answer. When it comes line by line, each finished block of the page is handed on at once. */
async function readGateway(response, onPart) {
  if (!String(response.headers?.get?.("content-type") || "").includes("ndjson") || !response.body) {
    return { status: response.status, data: await response.json().catch(() => ({})) };
  }
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let rest = "", last = null;
  for (;;) {
    const { done, value } = await reader.read();
    rest += done ? decoder.decode() : decoder.decode(value, { stream: true });
    const lines = rest.split("\n");
    rest = done ? "" : lines.pop();
    for (const line of lines) {
      if (!line.trim()) continue;
      let item;
      try { item = JSON.parse(line); } catch { continue; }
      if (item.final) last = { status: Number(item.status) || 502, data: item.final };
      else if (item.partial && onPart) await onPart(item.partial);
    }
    if (done) break;
  }
  return last || { status: 503, data: { status: "busy", reason: "ai_gateway_interrupted" } };
}
/** Keeps the blocks written so far beside the page, for everyone who has it open. They are removed when the writing ends. */
const savePartial = (slug) => async (partial) => {
  const text = JSON.stringify(partial);
  if (text.length > 60000 || /https?:|javascript:|data:text|<[a-z/!]/i.test(text)) return;
  try {
    await getDb()`UPDATE public.topic_pages SET content = COALESCE(content, '{}'::jsonb) || jsonb_build_object('partial', ${text}::jsonb), updated_at = now()
      WHERE slug = ${slug} AND status = 'generating'`;
  } catch (error) { console.warn("[topic-write] progress not saved:", String(error?.message || error).slice(0, 120)); }
};
async function invokeGateway(token, payload, timeoutMs = 90000, onPart) {
  try {
    const response = await fetch(AI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: AI_PUBLISHABLE_KEY,
        authorization: `Bearer ${token}`,
        "x-neon-authorization": token,
        ...(onPart ? { "x-ompath-stream": "1" } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return await readGateway(response, onPart);
  } catch (error) {
    console.error("[topic-write] AI gateway unavailable:", String(error?.message || error).slice(0, 180));
    return { status: 503, data: { status: "busy", reason: "ai_gateway_unavailable" } };
  }
}
async function invokePublicGateway(payload, guestIp, timeoutMs = 90000, onPart) {
  try {
    const response = await fetch(AI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: AI_PUBLISHABLE_KEY, "x-ompath-guest-ip": String(guestIp || "unknown").slice(0, 80), ...(onPart ? { "x-ompath-stream": "1" } : {}) },
      body: JSON.stringify({ task: "public_topic", ...payload }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return await readGateway(response, onPart);
  } catch (error) {
    console.error("[topic-write] Supabase public AI gateway unavailable:", String(error?.message || error).slice(0, 180));
    return { status: 503, data: { status: "busy", reason: "ai_gateway_unavailable", retryAfterMs: 15000 } };
  }
}

function safeTopicPage(page) {
  if (!isComprehensiveTopicPage(page) || !safeTopicVisuals(page.visuals)) return false;
  const { visuals: _visuals, ...textPage } = page;
  const serial = JSON.stringify(textPage);
  return serial.length <= 60000 && !(/https?:|javascript:|data:text/i.test(serial) || serial.toLowerCase().includes("www.")
    || /<[a-z/!]/i.test(serial) || /(?:onerror|onload)\s*=/i.test(serial));
}
/** An older page that is shorter than today's standard but can be read. It stays on the site as it is: opening it never takes it down
 *  and never spends AI. The daily job improves these pages while they stay online. */
function readableTopicPage(page) {
  if (!page || page.medical === false || !Array.isArray(page.sections) || page.sections.length < 3 || String(page.summary || "").length < 40) return false;
  const { visuals: _visuals, ...textPage } = page;
  return !/https?:|javascript:|data:text|<[a-z/!]|(?:onerror|onload)\s*=/i.test(JSON.stringify(textPage));
}
function safeDeep(deep) {
  return Boolean(deep && typeof deep === "object" && Array.isArray(deep.sections)
    && deep.sections.length >= 4 && Array.isArray(deep.exam) && deep.exam.length >= 6
    && JSON.stringify(deep).length <= 90000
    && !/(https?:|www\.|<[a-z/!]|javascript:|onerror\s*=|data:text)/i.test(JSON.stringify(deep)));
}

// Crawlers may read saved pages, but only people may spend AI quota on new ones.
const BOT_AGENT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp|curl|wget|python-requests/i;

async function generateGuestTopic({ slug, name, category, context, choices, ip, agent }) {
  const existing = await getDb()`SELECT status, content, updated_at, name FROM public.topic_pages WHERE slug = ${slug} LIMIT 1`;
  const row = existing[0];
  if (row?.status === "published" && (safeTopicPage(row.content) || readableTopicPage(row.content))) {
    return { status: 200, data: { status: "published", page: row.content, saved: true, slug, name: row.name || name, existing: true } };
  }
  if (row?.status === "rejected") return { status: 404, data: { status: "rejected" } };
  const age = row ? Date.now() - Date.parse(row.updated_at || 0) : Infinity;
  if (row?.status === "generating" && age < 3 * 60_000) return { status: 202, data: { status: "generating", slug, name } };
  if (row?.status === "failed" && age < 45_000) return { status: 503, data: { status: "busy", retryAfterMs: 5000 } };

  if (BOT_AGENT.test(agent || "")) return { status: 404, data: { status: "rejected", reason: "automated_client" } };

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
  if (!row && Number(count[0]?.total || 0) >= cap) return { status: 429, data: { status: "busy", reason: "daily_topic_cap" } };

  let claimed;
  if (row?.status === "published" && !safeTopicPage(row.content)) {
    // Legacy published rows that fail the same daily-workflow completeness gate must be eligible for repair.
    claimed = await getDb()`UPDATE public.topic_pages SET status = 'generating', updated_at = now()
      WHERE slug = ${slug} AND status = 'published' AND date_trunc('milliseconds', updated_at) = ${row.updated_at}::timestamptz
      RETURNING slug`;
  } else {
    claimed = await getDb()`INSERT INTO public.topic_pages (slug, name, category, status, updated_at)
      VALUES (${slug}, ${name}, ${category || null}, 'generating', now())
      ON CONFLICT (slug) DO UPDATE
        SET name = EXCLUDED.name, category = EXCLUDED.category, status = 'generating', updated_at = now()
        WHERE topic_pages.status <> 'published'
          AND (topic_pages.status <> 'generating' OR topic_pages.updated_at < now() - interval '3 minutes')
      RETURNING slug`;
  }
  if (!claimed.length) return { status: 202, data: { status: "generating", slug, name } };

  try {
    const generated = await invokePublicGateway({
      name,
      category,
      context: [String(context || ""), row?.content ? "Prior incomplete page to improve (do not treat as verified): " + JSON.stringify(row.content).slice(0, 1800) : ""].filter(Boolean).join("\n").slice(0, 3000),
      choices,
    }, ip, 110000, savePartial(slug));
    if (generated.status < 200 || generated.status >= 300) {
      throw new Error("Supabase public AI gateway returned HTTP " + generated.status + ": " + String(generated.data?.reason || generated.data?.error || "generation unavailable"));
    }
    if (generated.data?.status === "generating") return { status: 202, data: generated.data };
    if (generated.data?.status !== "generated" || !generated.data?.page?.medical) {
      await getDb()`UPDATE public.topic_pages SET content = content - 'partial', status = 'rejected', updated_at = now() WHERE slug = ${slug} AND status = 'generating'`;
      return { status: 404, data: { status: "rejected" } };
    }
    return { status: 200, data: generated.data };
  } catch (error) {
    console.error("[topic-write] Guest topic generation failed:", String(error?.message || error).slice(0, 180));
    try { await getDb()`UPDATE public.topic_pages SET content = content - 'partial', status = ${row?.status === "published" ? "published" : "failed"}, updated_at = now() WHERE slug = ${slug} AND status = 'generating'`; } catch { /* retain the original provider error */ }
    return { status: 503, data: { status: "busy", retryAfterMs: 5000 } };
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ status: "invalid" });
  const token = bearer(req);
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  if (body.mode === "status") {
    const slug = String(body.slug || "").trim();
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return res.status(400).json({ status: "invalid" });
    try {
      const rows = await getDb()`SELECT status, content, name FROM public.topic_pages WHERE slug = ${slug} LIMIT 1`;
      const row = rows[0];
      if (row?.status === "published" && (safeTopicPage(row.content) || readableTopicPage(row.content))) return res.status(200).json({ status: "published", page: row.content, saved: true, slug, name: row.name || slug });
      if (row?.status === "generating") return res.status(202).json({ status: "generating", slug, ...(row.content?.partial ? { partial: row.content.partial } : {}) });
      // answered with 200: the body carries the status, and the browser console stays free of red errors
      if (row?.status === "rejected") return res.status(200).json({ status: "rejected" });
      if (row?.status === "failed") return res.status(200).json({ status: "failed" });
      return res.status(200).json({ status: "missing" });
    } catch (error) {
      console.error("[topic-write] status lookup failed:", String(error?.message || error).slice(0, 160));
      return res.status(503).json({ status: "busy" });
    }
  }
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

  // One subject, one page: another spelling of a topic we have opens that topic, and a symptom or a medicine opens its page on the health site.
  if (!deepMode) {
    const have = await getDb()`SELECT status FROM public.topic_pages WHERE slug = ${slug} LIMIT 1`.catch(() => [{ status: "published" }]);
    if (have[0]?.status !== "published") {
      const covered = coveredBy(name); if (covered) return res.status(200).json({ status: "covered", to: covered.to, name: covered.name });
      const twin = await writtenAlready(getDb(), slug, name).catch(() => undefined); if (twin) return res.status(200).json({ status: "covered", to: `/topic/${twin.slug}`, name: twin.name });
    }
  }

  const category = String(body.category ?? "").slice(0, 60);
  const payload = deepMode
    ? { task: "deep", name, category, base: body.base && typeof body.base === "object" ? body.base : {},
        past: (Array.isArray(body.past) ? body.past : []).map((x) => String(x).slice(0, 240)).slice(0, 12), slug }
    : { task: "topic", name, category, context: String(body.context ?? "").slice(0, 3000),
        choices: body.choices && typeof body.choices === "object" ? body.choices : undefined };

  let claimedIncompletePublished = false;
  let claimedFreshRow = false;
  if (token && !deepMode) {
    const rows = await getDb()`SELECT status, content, updated_at, name FROM public.topic_pages WHERE slug = ${slug} LIMIT 1`;
    const existing = rows[0];
    if (existing?.content && !safeTopicPage(existing.content)) {
      payload.context = [String(payload.context || ""), "Prior incomplete page to improve (not independently complete): " + JSON.stringify(existing.content).slice(0, 1800)].filter(Boolean).join("\n").slice(0, 3000);
    }
    if (existing?.status === "published" && (safeTopicPage(existing.content) || readableTopicPage(existing.content))) {
      return res.status(200).json({ status: "published", page: existing.content, saved: true, slug, name: existing.name || name, existing: true });
    }
    const age = existing ? Date.now() - Date.parse(existing.updated_at || 0) : Infinity;
    if (existing?.status === "generating" && age < 3 * 60_000) {
      return res.status(202).json({ status: "generating", slug, name });
    }
    if (existing?.status === "failed" && age < 45_000) {
      return res.status(503).json({ status: "busy", retryAfterMs: 5000 });
    }
    if (existing?.status === "published" && !safeTopicPage(existing.content)) {
      const claimed = await getDb()`UPDATE public.topic_pages SET status = 'generating', updated_at = now()
        WHERE slug = ${slug} AND status = 'published' AND date_trunc('milliseconds', updated_at) = ${existing.updated_at}::timestamptz
        RETURNING slug`;
      if (!claimed.length) return res.status(202).json({ status: "generating", slug, name });
      claimedIncompletePublished = true;
    }
    if (existing?.status !== "published") {
      // Claim a fresh row before generating, exactly like the guest path does.
      // Without a claim the status endpoint answers "missing" while the writer
      // runs (or after it dies), and browsers poll a page that can never appear.
      const claimed = await getDb()`INSERT INTO public.topic_pages (slug, name, category, status, updated_at)
        VALUES (${slug}, ${name}, ${category || null}, 'generating', now())
        ON CONFLICT (slug) DO UPDATE
          SET name = EXCLUDED.name, category = EXCLUDED.category, status = 'generating', updated_at = now()
          WHERE topic_pages.status <> 'published'
            AND (topic_pages.status <> 'generating' OR topic_pages.updated_at < now() - interval '3 minutes')
        RETURNING slug`;
      if (!claimed.length) return res.status(202).json({ status: "generating", slug, name });
      claimedFreshRow = true;
    }
  }
  const result = token
    ? await invokeGateway(token, payload, deepMode ? 90000 : 140000, deepMode ? undefined : savePartial(slug))
    : await generateGuestTopic({ slug, name, category, context: body.context, choices: payload.choices, ip, agent: String(req.headers["user-agent"] || "") });
  if (result.status < 200 || result.status >= 300) {
    if (claimedIncompletePublished || claimedFreshRow) await getDb()`UPDATE public.topic_pages SET content = content - 'partial', status = ${claimedIncompletePublished ? "published" : "failed"}, updated_at = now() WHERE slug = ${slug} AND status = 'generating'`;
    // Always carry a known application status so the browser can classify the
    // failure without starting a status poll that cannot succeed (a raw gateway
    // error body used to read as "busy" and trigger up to thirty doomed retries).
    const raw = result.data && typeof result.data === "object" ? result.data : {};
    const known = ["busy", "limit", "rejected", "failed", "generating", "published"];
    const status = known.includes(raw.status) ? raw.status
      : result.status === 429 || result.status === 503 ? "busy"
      : result.status === 402 ? "limit"
      : "failed";
    return res.status(result.status).json({ ...raw, status });
  }
  const data = result.data || {};
  // Another request may already be generating this topic. Preserve the 202
  // response so the browser can poll instead of treating it as validation failure.
  if (result.status === 202 || data.status === "generating") {
    return res.status(202).json({ status: "generating", slug: data.slug || slug, name: data.name || name });
  }

  try {
    if (deepMode) {
      if (data.status === "published" && data.saved) return res.status(200).json(data);
      if (data.status !== "generated" || !safeDeep(data.deep)) return res.status(500).json({ status: "failed", reason: "deep_validation" });
      const rows = await getDb()`SELECT public.save_topic_deep(
        ${slug}, ${name}, ${String(body.category ?? "").slice(0, 60)}, ${JSON.stringify(body.base || {})}::jsonb,
        ${JSON.stringify(data.deep)}::jsonb
      ) AS result`;
      const saved = rows[0]?.result;
      if (!saved?.ok) return res.status(500).json({ status: "failed", reason: saved?.reason || "persistence" });
      return res.status(200).json({ status: "published", deep: data.deep, saved: true, slug, name, quota: data.quota });
    }

    if (data.status === "published" && data.saved) return res.status(200).json(data);
    if (data.status !== "generated" || !data.page || data.page.medical !== true) {
      if (!token || claimedIncompletePublished || claimedFreshRow) await getDb()`UPDATE public.topic_pages SET content = content - 'partial', status = ${claimedIncompletePublished ? "published" : "failed"}, updated_at = now() WHERE slug = ${slug} AND status = 'generating'`;
      return res.status(500).json({ status: "failed", reason: "topic_validation" });
    }
    // Attach licensed visual references before persistence; lookup failures never block publication.
    const visuals = await findTopicVisuals(name);
    if (visuals.length) data.page.visuals = visuals;
    if (!safeTopicPage(data.page)) {
      if (!token || claimedIncompletePublished || claimedFreshRow) await getDb()`UPDATE public.topic_pages SET content = content - 'partial', status = ${claimedIncompletePublished ? "published" : "failed"}, updated_at = now() WHERE slug = ${slug} AND status = 'generating'`;
      return res.status(500).json({ status: "failed", reason: "topic_validation" });
    }
    // publish_topic_page only accepts a signed-in caller. A visitor's page has passed the same checks and the visitor limits
    // above, so the server saves it itself; asking the function refused every one of them and wasted the AI quota.
    const model = String(data.page.model || "groq").slice(0, 60);
    const rows = token
      ? await getDb()`SELECT public.publish_topic_page(
          ${slug}, ${name.slice(0, 80)}, ${category}, ${JSON.stringify(data.page)}::jsonb, ${model}
        ) AS result`
      : (await getDb()`UPDATE public.topic_pages
          SET content = ${JSON.stringify(data.page)}::jsonb, status = 'published', model = ${model}, generator_model = ${model}, reviewed = false,
              ai_review_status = 'passed', ai_review_model = ${String(data.page.aiReview?.model || "").slice(0, 60)}, ai_reviewed_at = now(), updated_at = now()
          WHERE slug = ${slug} AND status = 'generating' RETURNING slug`).map(() => ({ result: { ok: true, existing: false } }));
    const saved = rows[0]?.result;
    if (!saved?.ok) {
      if (!token || claimedIncompletePublished || claimedFreshRow) await getDb()`UPDATE public.topic_pages SET content = content - 'partial', status = ${claimedIncompletePublished ? "published" : "failed"}, updated_at = now() WHERE slug = ${slug} AND status = 'generating'`;
      return res.status(saved?.reason === "busy" ? 429 : 500).json({ status: "failed", reason: saved?.reason || "persistence" });
    }
    return res.status(200).json({ status: "published", page: data.page, saved: true, slug, name, quota: data.quota, existing: saved.existing === true });
  } catch (error) {
    console.error("[topic-write] Neon persistence failed:", String(error?.message || error).slice(0, 220));
    if (!token || claimedIncompletePublished || claimedFreshRow) await getDb()`UPDATE public.topic_pages SET content = content - 'partial', status = ${claimedIncompletePublished ? "published" : "failed"}, updated_at = now() WHERE slug = ${slug} AND status = 'generating'`.catch(() => {});
    return res.status(503).json({ status: "failed", reason: "persistence_unavailable" });
  }
}
