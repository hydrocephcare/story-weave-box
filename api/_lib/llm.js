// Admin-side structured AI requests use Supabase as the only model-execution boundary.
// Provider keys remain inside the Supabase Edge Function; Cloudflare API routes never call
// Groq, Gemini or xAI directly, including after gateway errors.
const list = (...values) => [...new Set(values.flatMap((value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return [];
  try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) return parsed.map((key) => String(key).trim()).filter(Boolean); } catch {}
  return raw.split(/[\s,;]+/).map((key) => key.trim()).filter(Boolean);
}))];

// Kept for compatibility with existing configuration diagnostics. This parser never
// makes a provider request or exposes a key.
export const parseProviderKeyEnv = (env = process.env, provider = "GROQ") => list(
  env[provider + "_API_KEYS"],
  env[provider + "_API_KEY"],
  ...Array.from({ length: 100 }, (_, i) => [
    env[provider + "_API_KEY_" + (i + 1)],
    env[provider + "_API_KEY" + (i + 1)],
  ]).flat()
);

const AI_URL = "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai";
const AI_PUBLISHABLE_KEY = "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP";

/** The longest request the gateway reads (supabase/functions/ompath-ai). */
export const PROMPT_LIMIT = 90000;

/**
 * One text from the messages, never longer than `limit`. The instructions (first system message) and the newest message are always kept whole:
 * the older turns are dropped first, oldest first. Cutting the end off, as before, lost the very thing the administrator had just asked.
 */
export function fitPrompt(msgs, limit = PROMPT_LIMIT) {
  const text = msgs.map((m) => String(m?.content ?? ""));
  const join = (parts) => parts.filter(Boolean).join("\n\n");
  if (join(text).length <= limit) return join(text);
  const first = text[0] ?? "", last = text.length > 1 ? text[text.length - 1] : "";
  const middle = text.slice(1, -1);
  while (middle.length && join([first, ...middle, last]).length > limit) middle.shift();
  const all = join([first, ...middle, last]);
  if (all.length <= limit) return all;
  // instructions and the newest message alone are too long: the message keeps its beginning, and both keep a fair share
  const room = limit - 2, head = first.slice(0, Math.max(room - last.length, Math.floor(room / 2)));
  return join([head, last.slice(0, room - head.length)]);
}

async function askSupabaseAI(prompt, provider, opt) {
  const token = String(opt.authToken || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    const error = new Error("A valid session is required to use the Supabase AI gateway.");
    error.status = 401;
    throw error;
  }
  if (prompt.length < 2) throw new Error("An AI prompt is required.");
  const wait = opt.timeoutMs || (opt.fast ? 22000 : 65000);

  const response = await fetch(AI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: AI_PUBLISHABLE_KEY,
      authorization: "Bearer " + token,
      "x-neon-authorization": token,
    },
    signal: AbortSignal.timeout(wait),
    body: JSON.stringify({
      task: "provider_call",
      provider,
      prompt,
      plain: opt.plain === true,
      temperature: opt.temperature ?? 0.3,
      maxTokens: opt.maxTokens ?? 4000,
      timeoutMs: Math.max(3000, wait - 3000),
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.text !== "string" || !data.text.trim()) {
    const error = new Error(String(data.detail || data.error || ("Supabase AI request failed (" + response.status + ").")).slice(0, 220));
    error.status = response.ok ? 502 : response.status || 502;
    throw error;
  }
  const used = String(data.providerUsed || "");
  if (used !== provider) {
    const error = new Error("Supabase AI gateway used a different provider than the requested route.");
    error.status = 503;
    throw error;
  }
  return { text: data.text, provider: used };
}

/** Which service answers first. A long request goes to Gemini: Groq's free service refuses it for its size. The other one is the reserve. */
export const providerOrder = (prefer, length) => (prefer === "gemini" || length > 20000 ? ["gemini", "groq"] : ["groq", "gemini"]);

const PLAIN = {
  401: "Your login has expired. Sign in again, then send it once more.",
  403: "Only an administrator can use this.",
  429: "Both AI services are resting after heavy use. Please try again in a few minutes.",
};

/** { text, provider } or { error, status }. Both services are tried before an error is shown; a login problem is never retried. */
export async function askJson(msgs, opt = {}) {
  const prompt = fitPrompt(msgs);
  let status = 0;
  const seen = [];
  for (const provider of providerOrder(opt.prefer, prompt.length)) {
    try {
      return await askSupabaseAI(prompt, provider, opt);
    } catch (error) {
      status = Number(error?.status) || 0;
      seen.push(provider + " " + (status || "no answer") + ": " + String(error?.message || error).slice(0, 120));
      if (status === 401 || status === 403) break;
    }
  }
  console.error("[admin-ai]", seen.join(" | "));
  return { error: PLAIN[status] || "The AI could not answer just now. Nothing was changed. Please try again in a minute.", status: status || 502, detail: seen.join(" | ") };
}
