// Access-triggered article review state. Gemini corrections are saved to articles.content; this client only displays review status and history.
import { supabase } from "@/integrations/supabase/client";

export interface Polish { title: string | null; description: string | null; content: string | null; image_query?: string | null; reason?: string | null; verdict: string | null; status: string; ai_review_status?: "passed" | "held" | null; ai_review_model?: string | null; ai_reviewed_at?: string | null; ai_review_issues?: unknown[]; verification_count?: number; open_count?: number; last_opened_at?: string | null; last_changes?: unknown[]; review_history?: unknown[] }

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
    return hit.v;
  } catch { return undefined; }
};
const store = (id: string, v: Polish | null) => {
  mem.set(id, v);
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, { at: number; v: Polish | null }>;
    const keys = Object.keys(all);
    if (keys.length > 150) for (const k of keys.slice(0, 50)) delete all[k];
    all[id] = { at: Date.now(), v: v ? { ...v, content: v.content } : null };
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* storage full or blocked: the page still works */ }
};

export const wantsPolish = (a: { category?: string | null; password_protected?: boolean | null }) => !a.password_protected;

/** The saved polished copy, or null when there is none yet. `fresh` skips what this device remembers. */
export async function getPolish(id: string, fresh = false): Promise<Polish | null> {
  if (!fresh) {
    if (mem.has(id)) return mem.get(id) ?? null;
    const s = readStored(id);
    if (s !== undefined) { mem.set(id, s); return s; }
  }
  try {
    const table = supabase as unknown as { from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { maybeSingle: () => Promise<{ data: Polish | null; error: unknown }> } } } };
    let { data, error } = await table.from("blog_polish").select("title,description,content,image_query,reason,verdict,status,ai_review_status,ai_review_model,ai_reviewed_at,ai_review_issues,verification_count,open_count,last_opened_at,last_changes,review_history").eq("article_id", id).maybeSingle();
    // a table made before the picture column existed: ask again without it
    if (error) ({ data, error } = await table.from("blog_polish").select("title,description,content,reason,verdict,status,ai_review_status,ai_review_model,ai_reviewed_at,ai_review_issues,verification_count,open_count,last_opened_at,last_changes,review_history").eq("article_id", id).maybeSingle());
    if (error) return null; // the table may not exist yet: the page carries on as before
    const row = data && (data.status === "done" || data.status === "partial") ? data : null;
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

/** The article with its polished title, description and text laid over it. */
export function applyPolish<T extends { id: string; title?: string | null; content: string; meta_title?: string | null; meta_description?: string | null }>(a: T, p: Polish): T {
  const out: T = { ...a };
  if (p.title) { out.title = p.title; out.meta_title = p.title; }
  if (p.description) out.meta_description = p.description;
  if (p.image_query) (out as { image_query?: string }).image_query = p.image_query;
  (out as any).ai_review_status = p.ai_review_status ?? null;
  (out as any).ai_review_model = p.ai_review_model ?? null;
  (out as any).ai_reviewed_at = p.ai_reviewed_at ?? null;
  (out as any).ai_review_count = Number(p.verification_count || 0);
  (out as any).ai_review_changes = p.last_changes ?? [];
  // the text only replaces the page when the whole page is done (a long page is polished a few pieces at a time)
  if (p.status === "done" && p.content && p.content.trim().length > 200) {
    // a label the AI left empty ("**In short:**" with nothing after it) is not shown
    out.content = p.content.replace(/^[ \t]*\*{0,2}\s*In short\s*:?\s*\*{0,2}\s*:?[ \t]*\n/gim, "").replace(/\n{3,}/g, "\n\n");
    polishedIds.add(a.id);
  }
  return out;
}
