/**
 * Last good copy of public reference data. Guests get a copy under five minutes old
 * straight away, which is faster and spares the database. Otherwise it is served only
 * when the Neon Data API cannot answer (502/503/504 or network failure).
 *
 * Only catalogue-style reads are kept. Personal tables (profiles, progress,
 * reviews) are never written to the browser.
 */
const PREFIX = "read-fallback:v1:";
const MAX_AGE_MS = 7 * 24 * 60 * 60_000;
const FRESH_MS = 5 * 60_000;
const MAX_BYTES = 200_000;

// app_settings can hold admin-only values, so settings are listed one by one.
const PUBLIC_SETTINGS = new Set([
  "site_config",
  "subscriptions_enabled",
  "founder_page_visible",
  "guest_slide_view",
  "redacted_names",
  "show_content_counts",
]);

const userOf = (authorization: string): string => {
  const payload = authorization.split(".")[1];
  if (!payload) return "guest";
  try {
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    if (/anon/i.test(String(claims.role || ""))) return "guest";
    return String(claims.sub || "guest");
  } catch {
    return "guest";
  }
};

/** Storage key for a cacheable read, or null when the response must not be kept. */
export function fallbackKey(url: string, authorization: string): string | null {
  const { pathname, search, searchParams } = new URL(url);
  const table = pathname.split("/rest/v1/")[1];
  const cacheable =
    table === "academic_years" ||
    table === "semesters" ||
    table === "units" ||
    table === "rpc/exam_catalog" ||
    // Published catalogue lists; the filter keeps drafts out of the browser.
    (["mcq_sets", "flashcard_sets", "full_papers", "articles", "stories"].includes(table) && searchParams.get("published") === "eq.true") ||
    (table === "ai_cases" && searchParams.get("status") === "eq.published") ||
    (table === "contests" && searchParams.get("published") === "eq.true") ||
    (table === "topic_pages" && searchParams.get("status") === "eq.published") ||
    (table === "app_settings" && PUBLIC_SETTINGS.has((searchParams.get("key") || "").replace(/^eq\./, "")));
  return cacheable ? `${PREFIX}${userOf(authorization)}:${table}${search}` : null;
}

export async function rememberRead(key: string, response: Response): Promise<void> {
  try {
    const body = await response.clone().text();
    if (body.length > MAX_BYTES) return;
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), body }));
  } catch {
    // Storage can be full, blocked or absent; the live response still stands.
  }
}

/** A recent copy for a signed-out visitor, so the page need not wait for the database. */
export function freshRead(key: string): Response | null {
  // news comes in all day, so its lists are asked for again after a minute
  return key.startsWith(PREFIX + "guest:") ? recallRead(key, key.includes(":stories?") ? 60_000 : FRESH_MS) : null;
}

export function recallRead(key: string, maxAgeMs = MAX_AGE_MS): Response | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null") as { at: number; body: string } | null;
    if (!saved || Date.now() - saved.at > maxAgeMs) return null;
    return new Response(saved.body, { status: 200, headers: { "Content-Type": "application/json" } });
  } catch {
    return null;
  }
}
