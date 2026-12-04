// Admin-side structured AI requests use Supabase as the only model-execution boundary.
// Provider keys remain inside the Supabase Edge Function; Cloudflare API routes never call
// Groq, Gemini or xAI directly, including after gateway errors.
const list = (...values) => [...new Set(values.flatMap((value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return [];
  try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) return parsed.map((key) => String(key).trim()).filter(Boolean); } catch {}
  return raw.split(/[\\s,;]+/).map((key) => key.trim()).filter(Boolean);
}))];

// Kept for compatibility with the existing provider-rotation tests and configuration
// diagnostics. This parser never makes a provider request or exposes a key.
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

async function askSupabaseAI(msgs, opt) {
  const token = String(opt.authToken || "").replace(/^Bearer\\s+/i, "").trim();
  if (!token) {
    const error = new Error("A valid session is required to use the Supabase AI gateway.");
    error.status = 401;
    throw error;
  }

  const provider = opt.prefer === "gemini" ? "gemini"
    : opt.prefer === "groq" || opt.prefer === "grok" ? "groq"
    : "auto";
  const prompt = msgs.map((m) => String(m.content ?? "")).join("\\n\\n").slice(0, 26000);
  if (prompt.length < 2) throw new Error("An AI prompt is required.");

  const response = await fetch(AI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: AI_PUBLISHABLE_KEY,
      authorization: "Bearer " + token,
      "x-neon-authorization": token,
    },
    signal: AbortSignal.timeout(opt.timeoutMs || (opt.fast ? 15000 : 65000)),
    body: JSON.stringify({
      task: "provider_call",
      provider,
      prompt,
      plain: false,
      temperature: opt.temperature ?? 0.3,
      maxTokens: opt.maxTokens ?? 4000,
      timeoutMs: opt.timeoutMs || (opt.fast ? 12000 : 60000),
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.text !== "string" || !data.text.trim()) {
    const error = new Error(String(data.error || data.detail || ("Supabase AI request failed (" + response.status + ").")).slice(0, 220));
    error.status = response.status || 502;
    throw error;
  }

  const used = String(data.providerUsed || "");
  if (!["groq", "gemini"].includes(used)) {
    const error = new Error("Supabase AI gateway did not identify the provider used.");
    error.status = 503;
    throw error;
  }
  if (provider !== "auto" && used !== provider) {
    const error = new Error("Supabase AI gateway used a different provider than the requested route.");
    error.status = 503;
    throw error;
  }
  return { text: data.text, provider: used };
}

export async function askJson(msgs, opt = {}) {
  try {
    return await askSupabaseAI(msgs, opt);
  } catch (error) {
    const status = Number(error?.status) || 0;
    const message = String(error?.message || error).slice(0, 180);
    // Do not bypass authentication, entitlements, provider quotas or gateway errors
    // with direct provider keys. The gateway is the sole execution boundary.
    return { error: status ? "Supabase AI gateway (" + status + "): " + message : "Supabase AI gateway unavailable: " + message };
  }
}
