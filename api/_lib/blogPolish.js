// POST /api/ai-polish { id }: runs a fresh Gemini editorial/clinical review whenever a real reader opens a public article.
// Grok is used for the initial article draft; Gemini refines and independently checks the result on every later access.
// Passed corrections are written to articles.content so every reader and every refresh receives the same saved version.
import { askGrokModel } from "../../supabase/functions/_shared/topicAi.js";
import { polishArticle } from "./blogPolishRun.js";
import { verifyBlogContent } from "./blogPolishVerify.js";
import { getPolishSql, hasPolishWriteKey } from "./neonPolishStore.js";
import { isTrustedBlogWorkflow } from "./blogPolishAuth.js";
import { supabaseAiEnv } from "./supabaseAiEnv.js";
import { plain } from "./blogPolishCore.js";

const DAILY_CAP = Number(process.env.POLISH_DAILY_CAP || 40);
const hits = new Map();
const LIMIT = 40;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function firstImage(content) {
  const text = String(content || "");
  return text.match(/!\\[[^\\]]*\\]\\((https?:\\/\\/[^\\s)]+)\\)/i)?.[1]
    || text.match(/<img[^>]+src=["'](https?:\\/\\/[^"']+)["'][^>]*>/i)?.[1]
    || null;
}

function wordCount(text) {
  return plain(text).split(/\\s+/).filter(Boolean).length;
}

function metaDescription(article, candidate, drafted) {
  const existing = String(drafted?.description || article.meta_description || "").replace(/\\s+/g, " ").trim();
  const source = existing.length >= 60 ? existing : plain(candidate).slice(0, 155);
  return source.slice(0, 160).replace(/\\s+\\S*$/, "").replace(/[,:;\\s]+$/, "") + (source.length > 160 ? "." : "");
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ status: "invalid" });
  const workflow = await isTrustedBlogWorkflow(req.headers.authorization);
  const xai = String(process.env.XAI_API_KEYS || process.env.XAI_API_KEY || process.env.GROK_API_KEYS || process.env.GROK_API_KEY || "").trim();
  const gem = String(process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || "").trim();
  if (!gem) return res.status(503).json({ status: "unavailable", reason: "Gemini review is not configured." });
  const sql = getPolishSql();
  if (!(await hasPolishWriteKey())) return res.status(503).json({ status: "unavailable" });

  const now = Date.now();
  if (!workflow) {
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
    const mine = (hits.get(ip) || []).filter((t) => now - t < 3_600_000);
    if (mine.length >= LIMIT) return res.status(429).json({ status: "busy" });
    hits.set(ip, [...mine, now]);
    if (hits.size > 5000) hits.clear();
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const id = String(body.id ?? "");
  if (!UUID.test(id)) return res.status(400).json({ status: "invalid" });

  const got = await sql.query(
    "SELECT id,title,category,content,original_notes,published,deleted_at,password_protected,scheduled_at,meta_title,meta_description,featured_image,og_image_url,reading_time_minutes FROM public.articles WHERE id=$1 LIMIT 1",
    [id],
  );
  const article = got[0];
  if (!article || !article.published || article.deleted_at || article.password_protected || (article.scheduled_at && new Date(article.scheduled_at).getTime() > Date.now())) {
    return res.status(404).json({ status: "invalid" });
  }

  const existing = (await sql.query(
    "SELECT status,updated_at,title,description,content,reason,ai_review_status,verdict,verification_count,review_history FROM public.blog_polish WHERE article_id=$1 LIMIT 1",
    [id],
  ))[0];
  if (existing?.verdict === "irrelevant") return res.status(200).json({ status: "skipped", more: false });

  // One active review per article. A later visit can always claim a fresh review after the previous one finishes.
  let claimed;
  if (existing) {
    claimed = await sql.query(
      "UPDATE public.blog_polish SET status='working',open_count=open_count+1,last_opened_at=now(),updated_at=now() WHERE article_id=$1 AND (status<>'working' OR updated_at<now()-interval '5 minutes') RETURNING article_id",
      [id],
    );
  } else {
    const since = new Date(); since.setUTCHours(0, 0, 0, 0);
    const used = await sql.query("SELECT count(*)::int AS count FROM public.blog_polish WHERE created_at >= $1", [since.toISOString()]);
    if (Number(used[0]?.count || 0) >= DAILY_CAP && !workflow) return res.status(429).json({ status: "busy", more: false });
    claimed = await sql.query(
      "INSERT INTO public.blog_polish (article_id,status,open_count,last_opened_at) VALUES ($1,'working',1,now()) ON CONFLICT (article_id) DO NOTHING RETURNING article_id",
      [id],
    );
  }
  if (!claimed.length) return res.status(200).json({ status: "working", more: false });

  const env = supabaseAiEnv(req, { workflow });
  let drafted = null;
  let candidate = String(article.content || "");
  const firstReview = Number(existing?.verification_count || 0) === 0;

  try {
    // Grok creates/enriches the initial article draft once. Repeated opens do not pay for another Grok rewrite.
    if (firstReview && xai) {
      try {
        const ask = (prompt, timeoutMs, maxTokens) => askGrokModel(prompt, {
          env: { ...env, XAI_API_KEYS: xai, GROK_MODELS: process.env.GROK_MODELS },
          timeoutMs, maxTokens,
        }).then((result) => result.text);
        drafted = await polishArticle(article, ask, { chunk: false });
        if (drafted?.content && drafted.status === "done") candidate = drafted.content;
      } catch (error) {
        // An existing published article can still receive Gemini review if the Grok writer is temporarily unavailable.
        console.warn("[article-review] Grok initial draft unavailable:", String(error?.message || error).slice(0, 180));
      }
    }

    const review = await verifyBlogContent({ ...article, content: candidate }, candidate, env, { allowRepair: true, timeoutMs: 35000 });
    const passed = review.status === "passed" && Boolean(review.content);
    const finalContent = passed ? review.content : String(article.content || "");
    const image = firstImage(finalContent) || article.featured_image || article.og_image_url || null;
    const metaTitle = String(drafted?.title || article.meta_title || article.title || "Medical study notes").trim().slice(0, 60);
    const metaDesc = metaDescription(article, finalContent, drafted);
    const beforeWords = wordCount(article.content);
    const afterWords = wordCount(finalContent);
    const changed = passed && finalContent !== String(article.content || "");
    const changes = {
      changed,
      beforeWords,
      afterWords,
      summary: changed
        ? "Gemini refined the saved article, corrected or clarified content, and added relevant teaching context."
        : passed ? "Gemini completed the review; no material text change was required."
          : "Review held. The published article was left unchanged.",
    };

    if (passed) {
      // Optimistic content check prevents an AI review from overwriting an administrator's concurrent edit.
      const savedArticle = await sql.query(
        "UPDATE public.articles SET content=$1,meta_title=$2,meta_description=$3,featured_image=COALESCE(NULLIF(featured_image,''),$4),og_image_url=COALESCE(NULLIF(og_image_url,''),$4),updated_at=now() WHERE id=$5 AND content=$6 RETURNING id",
        [finalContent, metaTitle, metaDesc, image, id, String(article.content || "")],
      );
      if (!savedArticle.length) {
        changes.changed = false;
        changes.summary = "A concurrent article edit was detected. No AI changes were saved; the next access can review the latest version.";
        review.status = "held";
        review.issues = [{ severity: "high", where: "concurrent edit", problem: "The article changed while the AI review was running.", fix: "Review the latest saved article version on the next access." }];
      }
    }

    const finalPassed = review.status === "passed";
    const finalText = finalPassed ? finalContent : String(article.content || "");
    const historyEntry = {
      checked_at: review.at || new Date().toISOString(),
      check_number: Number(existing?.verification_count || 0) + 1,
      status: finalPassed ? "passed" : "held",
      model: review.model || "Gemini",
      changed: finalPassed && finalText !== String(article.content || ""),
      issues_found: (review.issues || []).length,
      summary: changes.summary,
    };
    const issuesJson = JSON.stringify(review.issues || []);
    const changesJson = JSON.stringify(changes);
    const historyJson = JSON.stringify(historyEntry);
    const saved = await sql.query(
      `UPDATE public.blog_polish SET
        title=COALESCE($2,title), description=COALESCE($3,description), content=$4,
        verdict=COALESCE(verdict,'keep'), reason=$5, status='done', model=$6,
        ai_review_status=$7, ai_review_model=$8, ai_reviewed_at=$9,
        ai_review_issues=$10::jsonb, verification_count=verification_count+1,
        last_changes=$11::jsonb,
        review_history=CASE
          WHEN jsonb_array_length(COALESCE(review_history,'[]'::jsonb))>=25
            THEN (COALESCE(review_history,'[]'::jsonb)-0)||jsonb_build_array($12::jsonb)
          ELSE COALESCE(review_history,'[]'::jsonb)||jsonb_build_array($12::jsonb)
        END,
        updated_at=now()
       WHERE article_id=$1 RETURNING verification_count`,
      [id, metaTitle, metaDesc, finalText, finalPassed ? null : (review.issues?.[0]?.problem || "Gemini review held; published text unchanged."),
        firstReview ? "grok+gemini" : "gemini", finalPassed ? "passed" : "held", review.model || "Gemini",
        review.at || new Date().toISOString(), issuesJson, changesJson, historyJson],
    );
    return res.status(200).json({
      status: "done",
      verified: finalPassed,
      verificationCount: Number(saved[0]?.verification_count || 0),
      changed: Boolean(historyEntry.changed),
      more: false,
    });
  } catch (error) {
    await sql.query(
      "UPDATE public.blog_polish SET status='failed',reason=$2,updated_at=now() WHERE article_id=$1",
      [id, String(error?.message || "review failed").slice(0, 240)],
    );
    return res.status(/429|503/.test(String(error?.message || error)) ? 429 : 502).json({ status: "failed", more: false });
  }
}
