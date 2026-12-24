/** Which Data API reads Cloudflare may keep one shared copy of. Used by the browser client and the edge function alike. */
const PUBLIC_SETTINGS = new Set(["site_config", "subscriptions_enabled", "founder_page_visible", "guest_slide_view", "redacted_names", "show_content_counts"]);
const UNFILTERED = new Set(["academic_years", "semesters", "units", "rpc/exam_catalog"]);

/** Whether a read may be shared between visitors. Signed-in admins can see drafts, so only anonymous callers share unfiltered tables. */
export function isShareableRead(table: string, params: URLSearchParams, anonymous: boolean): boolean {
  if (UNFILTERED.has(table)) return anonymous;
  if (["mcq_sets", "flashcard_sets", "full_papers", "articles", "stories"].includes(table)) return params.get("published") === "eq.true";
  if (table === "ai_cases") return params.get("status") === "eq.published";
  if (table === "contests") return params.get("published") === "eq.true";
  if (table === "topic_pages") return params.get("status") === "eq.published";
  if (table === "app_settings") return PUBLIC_SETTINGS.has((params.get("key") || "").replace(/^eq\./, ""));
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

