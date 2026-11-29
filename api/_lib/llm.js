import { remoteProviderCall } from "../../supabase/functions/_shared/topicAi.js";
// One place that talks to the AI providers for every admin tool. It tries several models on several keys, in an order that suits the job, retries when a provider
// says "slow down", drops options a model rejects, and tells the caller WHY it failed (rate limit, missing key, refused) instead of a bare "busy".
const list = (v) => {
  const raw = String(v ?? "").trim();
  if (!raw) return [];
  try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) return [...new Set(parsed.map((key) => String(key).trim()).filter(Boolean))]; } catch {}
  return [...new Set(raw.split(/[\s,;]+/).map((key) => key.trim()).filter(Boolean))];
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let turn = 0;
// a model that just said "quota used up" (429) or "does not exist" (404) is skipped for a while, so one bad model does not slow every request
const cool = new Map();
const cooled = (id) => (cool.get(id) || 0) > Date.now();
const noteFail = (id, status) => { if (status === 429) cool.set(id, Date.now() + 60_000); else if (status === 404) cool.set(id, Date.now() + 3_600_000); };

const GROQ_MODELS = () => list(process.env.GROQ_CHAT_MODELS || "openai/gpt-oss-120b,qwen/qwen3.8-27b,openai/gpt-oss-20b");
const GEMINI_MODELS = () => list(process.env.GEMINI_CHAT_MODELS || "gemini-3.8-flash,gemini-3.5-flash-lite,gemini-2.5-flash,gemini-2.5-flash-lite");

async function viaGroq(msgs, opt, why) {
  const keys = list(process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY); if (!keys.length) { why.push("no Groq key"); return null; }
  const start = turn++ % keys.length;
  const tooBig = new Set();   // a request that is too large for a model is too large on every key: do not repeat it
  const models = opt.fast ? ["openai/gpt-oss-20b", ...GROQ_MODELS().filter((m) => m !== "openai/gpt-oss-20b")] : GROQ_MODELS();
  for (let i = 0; i < keys.length; i++) for (const model of models) {
    const cid = `groq:${model}:${(start + i) % keys.length}`;
    if (tooBig.has(model) || cooled(cid)) continue;
    for (const json of [true, false]) {
      try {
        const body = { model, messages: msgs, temperature: opt.temperature ?? 0.3, max_tokens: opt.maxTokens ?? 4000, ...(opt.fast && /^openai\/gpt-oss/.test(model) ? { reasoning_effort: "low" } : {}), ...(json ? { response_format: { type: "json_object" } } : {}) };
        const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", signal: AbortSignal.timeout(opt.fast ? 9000 : 30000), headers: { "content-type": "application/json", Authorization: `Bearer ${keys[(start + i) % keys.length]}` }, body: JSON.stringify(body) });
        if (r.ok) { const t = (await r.json())?.choices?.[0]?.message?.content; if (t) return t; why.push(`${model}: empty answer`); break; }
        const detail = (await r.text().catch(() => "")).slice(0, 140);
        why.push(`${model}: ${r.status}${r.status === 429 ? " rate limit" : r.status === 413 ? " too large" : ""}`);
        if (r.status === 400 && json) continue;  // this model did not accept JSON mode: try it plain
        if (r.status === 413) tooBig.add(model); else noteFail(cid, r.status);
        void detail; break;
      } catch (e) { why.push(`${model}: ${String(e?.message ?? e).slice(0, 60)}`); break; }
    }
  }
  return null;
}

async function viaGrok(msgs, opt, why) {
  const remotePrompt = msgs.map((m) => String(m.role).toUpperCase() + ":\n" + String(m.content || "")).join("\n\n");
  try {
    const remote = await remoteProviderCall("grok", remotePrompt, { env: opt.env || {}, timeoutMs: opt.timeoutMs || 55000, maxTokens: opt.maxTokens || 8000, plain: false, temperature: opt.temperature ?? 0.7 });
    if (remote?.text) return remote.text;
  } catch (error) { why.push("Supabase Grok gateway: " + String(error?.message || error).slice(0, 80)); }
  const keys = list(process.env.XAI_API_KEYS || process.env.XAI_API_KEY);
  if (!keys.length) { why.push("no Grok (XAI) key"); return null; }
  const models = list(process.env.GROK_MODELS || process.env.XAI_MODELS || "grok-4.7");
  const start = turn++ % keys.length;
  for (let i = 0; i < keys.length; i++) for (const model of models) {
    try {
      const r = await fetch("https://api.x.ai/v1/responses", {
        method: "POST",
        signal: AbortSignal.timeout(opt.timeoutMs || 55000),
        headers: { "content-type": "application/json", Authorization: `Bearer ${keys[(start + i) % keys.length]}` },
        body: JSON.stringify({
          model,
          input: msgs.map((m) => ({ role: m.role, content: m.content })),
          max_output_tokens: opt.maxTokens ?? 8000,
          temperature: opt.temperature ?? 0.7,
          store: false,
          reasoning: { effort: "low" },
        }),
      });
      if (!r.ok) {
        why.push(`Grok ${model}: ${r.status}`);
        if (r.status === 429 || r.status === 404) noteFail(`grok:${model}:${i}`, r.status);
        if (r.status === 401 || r.status === 403) break;
        continue;
      }
      const data = await r.json();
      const text = String(data.output_text ?? (data.output ?? []).flatMap((item) =>
        (item.content ?? []).filter((part) => part.type === "output_text").map((part) => part.text ?? "")
      ).join("\n")).trim();
      if (text) return text;
      why.push(`Grok ${model}: empty answer`);
    } catch (error) {
      why.push(`Grok ${model}: ${String(error?.message ?? error).slice(0, 60)}`);
    }
  }
  return null;
}

async function viaGemini(msgs, opt, why) {
  const remotePrompt = msgs.map((m) => String(m.role).toUpperCase() + ":\n" + String(m.content || "")).join("\n\n");
  try {
    const remote = await remoteProviderCall("gemini", remotePrompt, { env: opt.env || {}, timeoutMs: opt.timeoutMs || 50000, maxTokens: opt.maxTokens || 8000, plain: false, temperature: opt.temperature ?? 0.3 });
    if (remote?.text) return remote.text;
  } catch (error) { why.push("Supabase Gemini gateway: " + String(error?.message || error).slice(0, 80)); }
  const keys = list(process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY); if (!keys.length) { why.push("no Gemini key"); return null; }
  const system = msgs[0].content;
  const contents = msgs.slice(1).map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const start = turn++ % keys.length;
  for (let i = 0; i < keys.length; i++) for (const model of GEMINI_MODELS()) {
    const cid = `gemini:${model}:${(start + i) % keys.length}`;
    if (cooled(cid)) continue;
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", signal: AbortSignal.timeout(opt.fast ? 12000 : 45000), headers: { "content-type": "application/json", "x-goog-api-key": keys[(start + i) % keys.length] }, body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { responseMimeType: "application/json", temperature: opt.temperature ?? 0.3, maxOutputTokens: opt.maxTokens ?? 8000 } }) });
      if (r.ok) { const t = (await r.json())?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join(""); if (t?.trim()) return t; why.push(`${model}: empty answer`); continue; }
      why.push(`${model}: ${r.status}${r.status === 429 ? " rate limit" : ""}`); noteFail(cid, r.status);
    } catch (e) { why.push(`${model}: ${String(e?.message ?? e).slice(0, 60)}`); }
  }
  return null;
}

/**
 * Ask for JSON text. opt.prefer = "gemini" for long writing jobs (big context, generous limits) or "groq" for short planning (fast).
 * Returns { text } or { error } where error says what went wrong in plain words.
 */
async function askSupabaseAI(msgs, opt) {
  const token = String(opt.authToken || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const prompt = msgs.map((m) => String(m.content ?? "")).join("\n\n").slice(0, 26000);
  const response = await fetch("https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP", authorization: `Bearer ${token}`, "x-neon-authorization": token },
    signal: AbortSignal.timeout(opt.timeoutMs || (opt.fast ? 15000 : 65000)),
    body: JSON.stringify({ task: "provider_call", provider: "auto", prompt, plain: false, temperature: opt.temperature ?? 0.3, maxTokens: opt.maxTokens ?? 4000, timeoutMs: opt.timeoutMs || (opt.fast ? 12000 : 60000) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.text !== "string" || !data.text.trim()) throw new Error(String(data.error || data.detail || ("Supabase AI request failed (" + response.status + ").")).slice(0, 220));
  return data.text;
}
export async function askJson(msgs, opt = {}) {
  // Explicit provider preferences are strict: Grok writes, Gemini refines, and neither silently falls back to the other.
  if (opt.authToken && !["grok", "gemini", "groq"].includes(opt.prefer)) {
    try { const text = await askSupabaseAI(msgs, opt); if (text) return { text, provider: "supabase" }; }
    catch (e) { return { error: String(e?.message || e), why: [String(e?.message || e)] }; }
  }
  const order = opt.prefer === "grok" ? [viaGrok] : opt.prefer === "gemini" ? [viaGemini] : opt.prefer === "groq" ? [viaGroq] : [viaGroq, viaGemini];
  const why = [];
  for (let round = 0; round < 2; round++) {
    for (const via of order) { const t = await via(msgs, opt, why); if (t) return { text: t, provider: opt.prefer || "fallback" }; }
    if (!why.some((w) => /rate limit|429/.test(w))) break;
    await sleep(2500);
  }
  const configured = list(process.env.XAI_API_KEYS || process.env.XAI_API_KEY).length + list(process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY).length + list(process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY).length;
  const limited = why.some((w) => /rate limit|429/.test(w));
  return { error: !configured ? "No AI key is set on the server." : limited ? "The AI providers are rate-limited right now (free quota used up for a moment). Wait about a minute and press send again." : `The AI providers refused the request (${[...new Set(why)].slice(0, 3).join("; ")}).`, why };
}
