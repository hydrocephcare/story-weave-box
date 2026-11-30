// A short answer to what was searched, streamed from the site's AI and kept for the session. Used by the search box (Ctrl+K) and the /search page.
// The free allowance is shared, so a visitor cannot use up the AI by searching.
import { supabase } from "@/integrations/supabase/client";

export const FREE_PER_DAY = 12;
const dayKey = () => `ompath_search_ai_${new Date().toISOString().slice(0, 10)}`;
export const usedToday = () => { try { return Number(localStorage.getItem(dayKey()) ?? 0); } catch { return 0; } };
const spend = () => { try { localStorage.setItem(dayKey(), String(usedToday() + 1)); } catch { /* ignore */ } };

export const cachedAnswer = (q: string): string | null => { try { return sessionStorage.getItem(`ompath_qa3_${q.trim().toLowerCase()}`); } catch { return null; } };

/** Worth asking about: a real question or term, not a course code. */
export const askable = (q: string) => q.trim().length >= 4 && !/^[A-Za-z]{3,4}\s?\d{3,4}/.test(q.trim());

/** Streams a short answer (three bullets); `onText` gets the text so far. Throws when nothing came back. */
async function once(q: string, sources: { title: string; subtitle?: string; snippet?: string }[], signal: AbortSignal, onText: (t: string) => void): Promise<string> {
  let token: string | null = null;
  try {
    const { data, error } = await supabase.auth.getSession();
    token = error ? null : data.session?.access_token ?? null;
  } catch {
    token = null;
  }

  // Ompath AI requires sign-in; exit cleanly without console 401s if unauthenticated
  if (!token || token.split(".").length !== 3) {
    return "";
  }

  const query = q.trim();
  const body = { question: `Identify what the student most likely means by "${query}". First output exactly one control line: TOPIC: <canonical medical topic> when it is a medical/scientific topic, or NOT_MEDICAL: <brief explanation and a helpful clarification question> when it is clearly unrelated to medicine or health. Correct likely spelling errors and common abbreviations. If the phrase is ambiguous, state the most likely medical interpretation and mention one alternative only when genuinely plausible. If you output TOPIC, follow it with exactly three concise, clinically accurate bullet points (about 60 words total) explaining that topic. If you output NOT_MEDICAL, do not add medical bullet points; briefly explain why the term does not appear medical and ask one useful clarification question. Use the site's notes first; do not invent a medical interpretation for clearly unrelated words.`, history: [], sources: sources.slice(0, 5).map((h) => ({ kind: "site", title: h.title, subtitle: h.subtitle, snippet: (h.snippet ?? "").slice(0, 900) })) };
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "authorization": `Bearer ${token}`,
    "x-neon-authorization": `Bearer ${token}`,
  };
  const r = await fetch("/api/ai-chat", { method: "POST", signal, headers, body: JSON.stringify(body) });
  if (!r.ok || !r.body) throw new Error("off");
  const reader = r.body.getReader(); const dec = new TextDecoder();
  let buf = "", out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n"); buf = lines.pop() ?? "";
    for (const l of lines) {
      const d = l.trim(); if (!d.startsWith("data:")) continue;
      const p = d.slice(5).trim(); if (!p || p === "[DONE]") continue;
      try { const piece = JSON.parse(p)?.choices?.[0]?.delta?.content; if (piece) { out += piece; onText(out); } } catch { /* partial */ }
    }
  }
  if (!out.trim()) throw new Error("empty answer");
  spend();
  try { sessionStorage.setItem(`ompath_qa3_${query.toLowerCase()}`, out); } catch { /* ignore */ }
  return out;
}

/** The server tries every key in turn; if the whole request still fails, it is asked once more before giving up. */
export async function streamQuickAnswer(q: string, sources: { title: string; subtitle?: string; snippet?: string }[], signal: AbortSignal, onText: (t: string) => void): Promise<string> {
  try { return await once(q, sources, signal, onText); } catch (e) {
    if ((e as Error).name === "AbortError" || (e as Error).message === "not medical") throw e;
    await new Promise((r) => setTimeout(r, 1200));
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    return once(q, sources, signal, onText);
  }
}
