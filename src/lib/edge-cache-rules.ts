/** Which Data API reads Cloudflare may keep one shared copy of. Used by the browser client and the edge function alike. */
const PUBLIC_SETTINGS = new Set(["site_config", "subscriptions_enabled", "founder_page_visible", "guest_slide_view", "redacted_names", "show_content_counts", "page_template_quality_article", "access_price_kes", "reveal_price_kes", "paywall_free_ratio", "pdf_download_enabled", "access_plans", "outline_sync", "monetise"]);
/** Rows that belong to one signed-in user: only ever kept under that user's own token, and only used when the Data API is failing. */
const PERSONAL = new Set(["profiles", "user_state", "user_resource_progress", "user_notifications", "user_bookmarks", "student_access"]);
const UNFILTERED = new Set(["academic_years", "semesters", "units", "rpc/exam_catalog"]);

/** Whether a read may be shared between visitors. Signed-in admins can see drafts, so only anonymous callers share unfiltered tables. */
export function isShareableRead(table: string, params: URLSearchParams, anonymous: boolean): boolean {
  if (UNFILTERED.has(table)) return anonymous;
  if (["mcq_sets", "flashcard_sets", "full_papers", "articles", "stories"].includes(table)) return params.get("published") === "eq.true";
  if (table === "ai_cases") return params.get("status") === "eq.published";
  if (table === "contests") return params.get("published") === "eq.true";
  if (table === "topic_pages") return params.get("status") === "eq.published";
  if (table === "essays") return params.get("published") === "eq.true";
  if (table === "contest_universities") return params.get("active") === "eq.true";
  if (table === "search_aliases") return params.get("approved") === "eq.true";
  if (table === "syllabus_topics") return params.get("published") === "eq.true";
  if (table === "medical_concepts" || table === "medical_concept_aliases") return params.get("approved") === "eq.true";
  if (table === "blog_polish" || table === "article_comments") return (params.get("article_id") || "").startsWith("eq.");
  if (table === "app_settings") { const key = (params.get("key") || "").replace(/^eq\./, ""); return PUBLIC_SETTINGS.has(key) || key.startsWith("page_template_quality_"); }
  return false;
}

export function isAnonymousToken(authorization: string): boolean {
  const payload = authorization.replace(/^Bearer\s+/i, "").split(".")[1];
  if (!payload) return true;
  try {
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return /anon/i.test(String(claims.role || ""));
  } catch {
    return false;
  }
}


/** How a read is kept. "shared" = one copy for everyone; "token" = a copy only the same signed-in token can read; null = not cached. */
export function readPlan(table: string, params: URLSearchParams, authorization: string): { scope: "shared" | "token"; freshSeconds: number } | null {
  const anonymous = isAnonymousToken(authorization);
  if (isShareableRead(table, params, anonymous)) return { scope: "shared", freshSeconds: 90 };
  if (anonymous || !/\S+\.\S+\.\S+/.test(authorization)) return null;
  if (UNFILTERED.has(table)) return { scope: "token", freshSeconds: 90 };
  if (PERSONAL.has(table)) return { scope: "token", freshSeconds: 0 };
  return null;
}
