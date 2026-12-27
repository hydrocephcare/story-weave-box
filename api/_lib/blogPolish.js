// POST /api/ai-polish { id }: runs a Gemini editorial/clinical repair for a trusted scheduled job or an authenticated Pro user.
// Gemini refines the article, an independent content check validates it, and only verified corrections are saved to Neon.
// Bounded prior versions are kept in a private Neon schema. Supabase is not an article store.
import { reviewStep } from "./blogPolishVerify.js";
import { getPolishSql } from "./neonPolishStore.js";
import { verifyNeonToken, isNeonAdmin } from "./neonAdmin.js";
import { isTrustedBlogWorkflow, looksLikeWorkflowToken } from "./blogPolishAuth.js";
import { supabaseAiEnv } from "./supabaseAiEnv.js";
import { plain } from "./blogPolishCore.js";

const hits = new Map();
const LIMIT = 120;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function firstImage(content) {
  const text = String(content || "");
  return text.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/i)?.[1]
    || text.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["'][^>]*>/i)?.[1]
    || null;
}

function wordCount(text) {
  return plain(text).split(/\s+/).filter(Boolean).length;
}

function metaTitle(article) {
  const source = String(article.title || article.meta_title || "Medical study notes").replace(/\s+/g, " ").trim();
  if (source.length <= 60) return source;
  const cut = source.slice(0, 60);
  const boundary = cut.lastIndexOf(" ");
  return (boundary > 35 ? cut.slice(0, boundary) : cut).replace(/[|,:;\s]+$/, "");
}

function metaDescription(article, candidate, drafted) {
  const existing = String(drafted?.description || article.meta_description || "").replace(/\s+/g, " ").trim();
  const source = existing.length >= 60 ? existing : plain(candidate).slice(0, 155);
  if (source.length <= 160) return source;
  return source.slice(0, 159).replace(/\s+\S*$/, "").replace(/[,:;\s]+$/, "") + "…";
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ status: "invalid" });
  const workflow = await isTrustedBlogWorkflow(req.headers.authorization);
  // Scheduled jobs are authenticated by their exact GitHub OIDC workflow identity.
  // Interactive repairs require a valid Neon Auth session; the AI gateway enforces
  // the Pro entitlement before Gemini is invoked.
  const sql = getPolishSql();
  if (!workflow && looksLikeWorkflowToken(req.headers.authorization)) {
    // the scheduled job itself: "login_required" hid what had really happened
    return res.status(401).json({ status: "identity_not_confirmed", reason: "The publishing workflow identity could not be confirmed." });
  }
  if (!workflow) {
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
    const user = await verifyNeonToken(token);
    if (!user) return res.status(401).json({ status: "login_required" });
    const admin = await isNeonAdmin(token);
    const grants = await sql.query(
      "SELECT EXISTS (SELECT 1 FROM public.access_grants WHERE (user_id=$1 OR lower(coalesce(email,''))=lower(coalesce($2,''))) AND (expires_at IS NULL OR expires_at>now()) AND coalesce(scope,'all') IN ('all','premium','content')) AS active",
      [user.id, user.email || ""],
    );
    if (!admin && grants[0]?.active !== true) {
      return res.status(403).json({ status: "pro_required", reason: "This repair tool is available to active Pro subscribers." });
    }
  }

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
    "SELECT id,title,category,content,original_notes,published,deleted_at,password_protected,scheduled_at,meta_title,meta_description,featured_image,og_image_url,reading_time_minutes,updated_at FROM public.articles WHERE id=$1 LIMIT 1",
    [id],
  );
  const article = got[0];
  if (!article || !article.published || article.deleted_at || article.password_protected || (article.scheduled_at && new Date(article.scheduled_at).getTime() > Date.now())) {
    return res.status(404).json({ status: "invalid" });
  }

  const existing = (await sql.query(
    "SELECT status,updated_at,title,description,content,reason,ai_review_status,verdict,verification_count,review_history,last_changes FROM public.blog_polish WHERE article_id=$1 LIMIT 1",
    [id],
  ))[0];

  // One active review per article. A later visit can always claim a fresh review after the previous one finishes.
  let claimed;
  if (existing) {
    claimed = await sql.query(
      "UPDATE public.blog_polish SET status='working',open_count=open_count+1,last_opened_at=now(),updated_at=now() WHERE article_id=$1 AND (status<>'working' OR updated_at<now()-interval '2 minutes') RETURNING article_id",
      [id],
    );
  } else {
    claimed = await sql.query(
      "INSERT INTO public.blog_polish (article_id,status,open_count,last_opened_at) VALUES ($1,'working',1,now()) ON CONFLICT (article_id) DO NOTHING RETURNING article_id",
      [id],
    );
  }
  if (!claimed.length) return res.status(200).json({ status: "working", more: false });

  const env = supabaseAiEnv(req, { workflow, feature: workflow ? "" : "ai_page_fix" });

  try {
    // Groq writes the initial draft at publication. This review stage is Gemini-only:
    // it refines and independently checks the current saved article without generating a second draft.
    // One short step per request; what is done so far is kept, so a slow provider or a used-up quota never throws work away.
    const step = await reviewStep(article, existing?.last_changes?.progress, env);
    if (!step.review) {
      await sql.query(
        "UPDATE public.blog_polish SET status='partial',reason=$2,last_changes=COALESCE(last_changes,'{}'::jsonb)||jsonb_build_object('progress',$3::jsonb),updated_at=now() WHERE article_id=$1",
        [id, step.reason || null, JSON.stringify(step.state)],
      );
      if (step.quota) return res.status(429).json({ status: "partial", reason: "quota_exhausted", more: false });
      return res.status(200).json({ status: "partial", more: true, hiccup: Boolean(step.hiccup), stage: step.state.stage, reason: step.reason });
    }
    const review = step.review;
    const passed = review.status === "passed" && Boolean(review.content);
    const finalContent = passed ? review.content : String(article.content || "");
    const image = firstImage(finalContent) || article.featured_image || article.og_image_url || null;
    const metaTitleValue = metaTitle(article);
    const metaDesc = metaDescription(article, finalContent, null);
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
        `WITH current_article AS MATERIALIZED (
          SELECT id,title,content,meta_title,meta_description,featured_image,og_image_url,reading_time_minutes
          FROM public.articles
          WHERE id=$6 AND content=$7 AND date_trunc('milliseconds',updated_at) IS NOT DISTINCT FROM $8::timestamptz
          FOR UPDATE
        ),
        updated AS (
          UPDATE public.articles AS a
          SET content=$1,meta_title=$2,meta_description=$3,
              featured_image=COALESCE(NULLIF(a.featured_image,''),$4),
              og_image_url=COALESCE(NULLIF(a.og_image_url,''),$4),
              reading_time_minutes=$5,updated_at=now()
          FROM current_article AS old
          WHERE a.id=old.id
          RETURNING a.id,
            old.title AS previous_title,
            old.content AS previous_content,
            old.meta_title AS previous_meta_title,
            old.meta_description AS previous_meta_description,
            old.featured_image AS previous_featured_image,
            old.og_image_url AS previous_og_image_url,
            old.reading_time_minutes AS previous_reading_time_minutes
        ),
        versioned AS (
          INSERT INTO app_private.article_versions
            (article_id,version_number,title,content,meta_title,meta_description,featured_image,og_image_url,reading_time_minutes,source,change_summary)
          SELECT
            u.id,
            COALESCE((SELECT MAX(v.version_number)+1 FROM app_private.article_versions v WHERE v.article_id=u.id),1),
            u.previous_title,u.previous_content,u.previous_meta_title,u.previous_meta_description,
            u.previous_featured_image,u.previous_og_image_url,u.previous_reading_time_minutes,
            'gemini_review',$9
          FROM updated u
          WHERE u.previous_content IS DISTINCT FROM $1
          RETURNING article_id
        ),
        pruned AS (
          DELETE FROM app_private.article_versions AS v
          USING updated AS u
          WHERE v.article_id=u.id
            AND u.previous_content IS DISTINCT FROM $1
            AND v.version_number <= COALESCE(
              (SELECT MAX(existing.version_number) FROM app_private.article_versions AS existing WHERE existing.article_id=u.id),0
            )-4
          RETURNING v.id
        )
        SELECT id,
          (SELECT COUNT(*) FROM versioned) AS versions_created,
          (SELECT COUNT(*) FROM pruned) AS versions_pruned
        FROM updated`,
        [finalContent, metaTitleValue, metaDesc, image, Math.max(1, Math.ceil(afterWords / 220)), id, String(article.content || ''), article.updated_at, String(changes.summary || "Gemini correction")],
      );
      if (!savedArticle.length) {
        changes.changed = false;
        changes.summary = "A concurrent article edit was detected. No AI changes were saved; the next access can review the latest version.";
        review.status = "held";
        review.issues = [{ severity: "high", where: "concurrent edit", problem: "The article changed while the AI review was running.", fix: "Review the latest saved article version on the next access." }];
      }
    }

    const finalPassed = review.status === "passed";
    changes.issues_fixed = finalPassed ? (review.resolvedIssues || []) : [];
    if (changes.issues_fixed.length) {
      changes.summary = "Gemini corrected " + changes.issues_fixed.length + " identified issue(s), then re-checked the revised article.";
    }
    const finalText = finalPassed ? finalContent : String(article.content || "");
    const historyEntry = {
      checked_at: review.at || new Date().toISOString(),
      check_number: Number(existing?.verification_count || 0) + 1,
      status: finalPassed ? "passed" : "held",
      model: review.model || "Gemini",
      changed: finalPassed && finalText !== String(article.content || ""),
      issues_found: (review.issues || []).length,
      issues_fixed: changes.issues_fixed.length,
      summary: changes.summary,
    };
    const issuesJson = JSON.stringify(review.issues || []);
    const changesJson = JSON.stringify(changes);
    const historyJson = JSON.stringify(historyEntry);
    const saved = await sql.query(
      `UPDATE public.blog_polish SET
        title=COALESCE($2,title), description=COALESCE($3,description), content=NULL,
        verdict=CASE WHEN $6='passed' THEN 'keep' ELSE COALESCE(verdict,'review') END, reason=$4, status='done', model=$5,
        ai_review_status=$6, ai_review_model=$7, ai_reviewed_at=$8,
        ai_review_issues=$9::jsonb, verification_count=verification_count+1,
        last_changes=$10::jsonb,
        review_history=CASE
          WHEN jsonb_array_length(COALESCE(review_history,'[]'::jsonb))>=25
            THEN (COALESCE(review_history,'[]'::jsonb)-0)||jsonb_build_array($11::jsonb)
          ELSE COALESCE(review_history,'[]'::jsonb)||jsonb_build_array($11::jsonb)
        END,
        updated_at=now()
       WHERE article_id=$1 RETURNING verification_count`,
      [id, metaTitleValue, metaDesc, finalPassed ? null : (review.issues?.[0]?.problem || "Gemini review held; published text unchanged."),
        "gemini", finalPassed ? "passed" : "held", review.model || "Gemini",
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
      "UPDATE public.blog_polish SET status='failed',reason=$2,last_changes=COALESCE(last_changes,'{}'::jsonb)-'progress',updated_at=now() WHERE article_id=$1",
      [id, String(error?.message || "review failed").slice(0, 240)],
    );
    const quota = Number(error?.status) === 429 || /quota/i.test(String(error?.message || error));
    if (quota) return res.status(429).json({ status: "failed", reason: "quota_exhausted", more: false });
    console.error("[blog-polish] review failed:", String(error?.message || error).slice(0, 240));
    // never 502: Cloudflare swaps it for its own page and the reason is lost
    const busy = [408, 425, 502, 503, 504].includes(Number(error?.status)) || /timed? ?out|timeout|aborted|unavailable|\b50[234]\b/i.test(String(error?.message || error));
    return res.status(busy ? 503 : 500).json({ code: busy ? "AI_BUSY" : "TASK_FAILED", status: "failed", more: false, reason: String(error?.message || "review failed").replace(/\s+/g, " ").slice(0, 160) });
  }
}
