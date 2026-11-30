// Access-triggered article review state. Gemini corrections are saved to articles.content; this client only displays review status and history.
import { supabase } from "@/integrations/supabase/client";

export interface Polish { title: string | null; description: string | null; content: string | null; image_query?: string | null; reason?: string | null; verdict: string | null; status: string; ai_review_status?: "passed" | "held" | null; ai_review_model?: string | null; ai_reviewed_at?: string | null; ai_review_issues?: unknown[]; verification_count?: number; open_count?: number; last_opened_at?: string | null; last_changes?: { summary?: string; changed?: boolean; issues_fixed?: unknown[] } | null; review_history?: unknown[] }

/** Pages whose polished copy has been applied: the rule-tidied copy must not replace it afterwards. */
export const polishedIds = new Set<string>();

const KEY = "ompath_polish_v1";
const mem = new Map<string, Polish | null>();

const readStored = (id: string): Polish | null | undefined => {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, { at: number; v: Polish | null }>;
    const hit = all[id];
    if (!hit) return undefined;
    // a finished polish is kept a day; "nothing yet" only a few minutes, so a page polished meanwhile shows up soon
    if (Date.now() - hit.at > (hit.v ? 86_400_000 : 300_000)) return undefined;
    const safe = hit.v ? { ...hit.v, content: null } : hit.v;
    if (hit.v?.content) {
      all[id] = { at: hit.at, v: safe };
      localStorage.setItem(KEY, JSON.stringify(all));
    }
    return safe;
  } catch { return undefined; }
};
const store = (id: string, v: Polish | null) => {
  mem.set(id, v);
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, { at: number; v: Polish | null }>;
    const keys = Object.keys(all);
    if (keys.length > 150) for (const k of keys.slice(0, 50)) delete all[k];
    all[id] = { at: Date.now(), v: v ? { ...v, content: null } : null };
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* storage full or blocked: the page still works */ }
};

export const wantsPolish = (a: { category?: string | null; password_protected?: boolean | null }) => !a.password_protected;

/** The saved review metadata, or null when there is none yet. `fresh` skips what this device remembers. */
export async function getPolish(id: string, fresh = false): Promise<Polish | null> {
  if (!fresh) {
    if (mem.has(id)) return mem.get(id) ?? null;
    const s = readStored(id);
    if (s !== undefined) { mem.set(id, s); return s; }
  }
  try {
    const table = supabase as unknown as { from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: Polish | null; error: unknown }> } } } };
    let { data, error } = await table.from("blog_polish").select("title,description,image_query,reason,verdict,status,ai_review_status,ai_review_model,ai_reviewed_at,ai_review_issues,verification_count,open_count,last_opened_at,last_changes,review_history").eq("article_id", id).maybeSingle();
    // a table made before the picture column existed: ask again without it
    if (error) ({ data, error } = await table.from("blog_polish").select("title,description,reason,verdict,status,ai_review_status,ai_review_model,ai_reviewed_at,ai_review_issues,verification_count,open_count,last_opened_at,last_changes,review_history").eq("article_id", id).maybeSingle());
    if (error) return null; // the table may not exist yet: the page carries on as before
    const row = data && (data.status === "done" || data.status === "partial") ? { ...data, content: null } : null;
    store(id, row);
    return row;
  } catch { return null; }
}

/**
 * Fire an access-triggered review without showing progress or blocking article reading.
 * Concurrent opens are deduplicated by the server; every completed visit review is counted.
 */
export async function requestPolish(id: string): Promise<{ status: string; more: boolean; progress: string; hiccup: boolean; verificationCount: number; changed: boolean }> {
  const none = { status: "", more: false, progress: "", hiccup: false, verificationCount: 0, changed: false };
  if (typeof navigator === "undefined" || navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse/i.test(navigator.userAgent)) return none;
  try {
    const r = await fetch("/api/ai-polish", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
      keepalive: true,
    });
    if (!r.ok) return none;
    const j = (await r.json().catch(() => ({}))) as { status?: string; more?: boolean; progress?: string; hiccup?: boolean; verificationCount?: number; changed?: boolean };
    return {
      status: j.status ?? "",
      more: Boolean(j.more),
      progress: j.progress ?? "",
      hiccup: Boolean(j.hiccup),
      verificationCount: Number(j.verificationCount || 0),
      changed: Boolean(j.changed),
    };
  } catch { return none; }
}

/** The article remains authoritative; this attaches review metadata only. */
export function applyPolish<T extends { id: string; title?: string | null; content: string; meta_title?: string | null; meta_description?: string | null }>(a: T, p: Polish): T {
  const out: T = { ...a };
  // Article text and SEO metadata now come directly from the articles row. The review table is status/history only.
  (out as any).ai_review_status = p.ai_review_status ?? null;
  (out as any).ai_review_model = p.ai_review_model ?? null;
  (out as any).ai_reviewed_at = p.ai_reviewed_at ?? null;
  (out as any).ai_review_count = Number(p.verification_count || 0);
  (out as any).ai_review_changes = p.last_changes ?? null;
  if (p.status === "done") polishedIds.add(a.id);
  return out;
}

/** A deliberate Pro-only repair request. The server validates the Neon session and the AI gateway checks the entitlement. */
export async function requestPageFix(id: string): Promise<{ status: string; verified: boolean; changed: boolean; reason?: string }> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return { status: "login_required", verified: false, changed: false };
    const response = await fetch("/api/ai-polish", {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id }),
    });
    const result = await response.json().catch(() => ({})) as { status?: string; verified?: boolean; changed?: boolean; reason?: string };
    return {
      status: result.status || (response.ok ? "unknown" : "failed"),
      verified: result.verified === true,
      changed: result.changed === true,
      reason: result.reason || (!response.ok ? "The page could not be repaired right now." : undefined),
    };
  } catch {
    return { status: "failed", verified: false, changed: false, reason: "The page could not be repaired right now. Please try again." };
  }
}
