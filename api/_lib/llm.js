import { remoteProviderCall } from "../../supabase/functions/_shared/topicAi.js";
// One place that talks to the AI providers for every admin tool. It tries several models on several keys, in an order that suits the job, retries when a provider
// says "slow down", drops options a model rejects, and tells the caller WHY it failed (rate limit, missing key, refused) instead of a bare "busy".
const list = (...values) => [...new Set(values.flatMap((value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return [];
  try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) return parsed.map((key) => String(key).trim()).filter(Boolean); } catch {}
  return raw.split(/[\s,;]+/).map((key) => key.trim()).filter(Boolean);
}))];
// Match the Supabase topic generator: plural lists, the primary key, and both numbered
// secret conventions (PROVIDER_API_KEY_1 and PROVIDER_API_KEY1), up to 100 keys.
export const parseProviderKeyEnv = (env = process.env, provider = "GROQ") => list(
  env[provider + "_API_KEYS"],
  env[provider + "_API_KEY"],
  ...Array.from({ length: 100 }, (_, i) => [
    env[provider + "_API_KEY_" + (i + 1)],
    env[provider + "_API_KEY" + (i + 1)],
  ]).flat()
);
const keysFor = (provider) => parseProviderKeyEnv(process.env, provider);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isDailyQuota = (value) => /quota exceeded|current\\s+quota|exceeded.{0,40}quota|quota.{0,40}exceeded|tokens?\\s+per\\s+day|\\bTPD\\b|requests?\\s+per\\s+day|daily\\s+(?:quota|limit)|billing\\s+limit/i.test(String(value ?? ""));
let turn = 0;
// a model that just said "quota used up" (429) or "does not exist" (404) is skipped for a while, so one bad model does not slow every request
const cool = new Map();
const keyTag = (key) => {
  let hash = 2166136261;
  for (let i = 0; i < String(key).length; i++) hash = Math.imul(hash ^ String(key).charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
};
const cooled = (id) => (cool.get(id) || 0) > Date.now();
const noteFail = (id, status) => { if (status === 429) cool.set(id, Date.now() + 60_000); else if (status === 404) cool.set(id, Date.now() + 3_600_000); };

const GROQ_MODELS = () => list(process.env.GROQ_CHAT_MODELS || "openai/gpt-oss-120b,qwen/qwen3.8-27b,openai/gpt-oss-20b");
const GEMINI_MODELS = () => list(process.env.GEMINI_CHAT_MODELS || "gemini-3.8-flash,gemini-3.5-flash-lite,gemini-2.5-flash,gemini-2.5-flash-lite");

async function viaGroq(msgs, opt, why) {
  const keys = keysFor("GROQ"); if (!keys.length) { why.push("no Groq key"); return null; }
  const start = turn++ % keys.length;
  const tooBig = new Set();   // a request that is too large for a model is too large on every key: do not repeat it
  const models = opt.fast ? ["openai/gpt-oss-20b", ...GROQ_MODELS().filter((m) => m !== "openai/gpt-oss-20b")] : GROQ_MODELS();
  for (let i = 0; i < keys.length; i++) for (const model of models) {
    const keyIndex = (start + i) % keys.length;
    const tag = keyTag(keys[keyIndex]);
    const cid = `groq:${model}:${tag}`;
    if (tooBig.has(model) || cooled(cid) || cooled("groq:key:" + tag)) continue;
    for (const json of [true, false]) {
      try {
        const body = { model, messages: msgs, temperature: opt.temperature ?? 0.3, max_tokens: opt.maxTokens ?? 4000, ...(opt.fast && /^openai\/gpt-oss/.test(model) ? { reasoning_effort: "low" } : {}), ...(json ? { response_format: { type: "json_object" } } : {}) };
        const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", signal: AbortSignal.timeout(opt.fast ? 9000 : 30000), headers: { "content-type": "application/json", Authorization: `Bearer ${keys[(start + i) % keys.length]}` }, body: JSON.stringify(body) });
        if (r.ok) { const t = (await r.json())?.choices?.[0]?.message?.content; if (t) return t; why.push(`${model}: empty answer`); break; }
        const detail = (await r.text().catch(() => "")).slice(0, 140);
        why.push(`${model}: ${r.status}${r.status === 429 ? " rate limit" : r.status === 413 ? " too large" : ""}`);
        if (r.status === 400 && json) continue;  // this model did not accept JSON mode: try it plain
        if (r.status === 413) tooBig.add(model);
        else if (r.status === 401 || r.status === 403) cool.set("groq:key:" + tag, Date.now() + 30 * 60_000);
        else if (r.status === 429 && isDailyQuota(detail)) cool.set("groq:key:" + tag, Date.now() + 12 * 60 * 60_000);
        else noteFail(cid, r.status);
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
  const keys = keysFor("XAI");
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
  const keys = keysFor("GEMINI"); if (!keys.length) { why.push("no Gemini key"); return null; }
  const system = msgs[0].content;
  const contents = msgs.slice(1).map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const start = turn++ % keys.length;
  for (let i = 0; i < keys.length; i++) for (const model of GEMINI_MODELS()) {
    const keyIndex = (start + i) % keys.length;
    const tag = keyTag(keys[keyIndex]);
    const cid = `gemini:${model}:${tag}`;
    if (cooled(cid) || cooled("gemini:key:" + tag)) continue;
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: "POST", signal: AbortSignal.timeout(opt.fast ? 12000 : 45000), headers: { "content-type": "application/json", "x-goog-api-key": keys[(start + i) % keys.length] }, body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { responseMimeType: "application/json", temperature: opt.temperature ?? 0.3, maxOutputTokens: opt.maxTokens ?? 8000 } }) });
      if (r.ok) { const t = (await r.json())?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join(""); if (t?.trim()) return t; why.push(`${model}: empty answer`); continue; }
      const detail = (await r.text().catch(() => "")).slice(0, 240);
      why.push(`${model}: ${r.status}${r.status === 429 ? " rate limit" : ""}`);
      if (r.status === 401 || r.status === 403) cool.set("gemini:key:" + tag, Date.now() + 30 * 60_000);
      else if (r.status === 429 && isDailyQuota(detail)) cool.set("gemini:key:" + tag, Date.now() + 12 * 60 * 60_000);
      else noteFail(cid, r.status);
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
    body: JSON.stringify({ task: "provider_call", provider: opt.prefer === "gemini" ? "gemini" : opt.prefer === "groq" || opt.prefer === "grok" ? "groq" : "auto", prompt, plain: false, temperature: opt.temperature ?? 0.3, maxTokens: opt.maxTokens ?? 4000, timeoutMs: opt.timeoutMs || (opt.fast ? 12000 : 60000) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.text !== "string" || !data.text.trim()) {
    const error = new Error(String(data.error || data.detail || ("Supabase AI request failed (" + response.status + ").")).slice(0, 220));
    error.status = response.status || 502;
    throw error;
  }
  return data.text;
}
export async function askJson(msgs, opt = {}) {
  const why = [];
  const gatewayRequired = opt.env?.OMPATH_SUPABASE_AI_REQUIRED === "true";

  // Supabase remains the primary production AI route. Only transient gateway or
  // provider outages may use the configured server-side backup keys; auth,
  // subscription, quota and entitlement failures are never bypassed.
  if (gatewayRequired) {
    if (!opt.authToken) return { error: "A valid session is required to use the Supabase AI gateway." };
    try {
      const text = await askSupabaseAI(msgs, opt);
      return text ? { text, provider: "supabase" } : { error: "Supabase AI gateway returned an empty response." };
    } catch (error) {
      const status = Number(error?.status) || 0;
      const message = String(error?.message || error);
      if ([401, 402, 403].includes(status) || /unauthori[sz]ed|subscription required|not entitled|payment required|quota exceeded|current\\s+quota|exceeded.{0,40}quota|quota.{0,40}exceeded|tokens?\\s+per\\s+day|\\bTPD\\b|requests?\\s+per\\s+day|daily\\s+(?:quota|limit)|billing\\s+limit/i.test(message)) {
        return { error: "Supabase AI gateway rejected this request: " + message.slice(0, 180) };
      }
      const transient = [408, 425, 429, 500, 502, 503, 504].includes(status) ||
        /timeout|timed out|abort|network|fetch failed|gateway unavailable|temporarily unavailable|high demand/i.test(message);
      if (!transient) return { error: "Supabase AI gateway unavailable: " + message.slice(0, 180) };
      why.push("Supabase AI temporarily unavailable; trying the configured backup providers: " + message.slice(0, 120));
    }
  }
  // Local development can use provider keys directly when no production
  // gateway requirement is configured. In production this path is reached only
  // after a transient Supabase outage has been confirmed above.
  if (!gatewayRequired && opt.authToken) {
    try {
      const text = await askSupabaseAI(msgs, opt);
      if (text) return { text, provider: "supabase" };
    } catch (e) {
      why.push("AI gateway unavailable: " + String(e?.message || e).slice(0, 120));
    }
  }
  // Provider preference controls order, not exclusivity: exhaust all keys of
  // the preferred provider, then try every key of the other provider.
  const primary = opt.prefer === "gemini" ? viaGemini : viaGroq;
  const secondary = primary === viaGroq ? viaGemini : viaGroq;
  const order = [primary, secondary];
  for (let round = 0; round < 2; round++) {
    for (const via of order) {
      const result = await via(msgs, opt, why);
      if (result) return { text: result, provider: via === primary ? (opt.prefer === "gemini" ? "gemini" : "groq") : (opt.prefer === "gemini" ? "groq" : "gemini") };
    }
    if (!why.some((w) => /rate limit|429/.test(w))) break;
    await sleep(2500);
  }
  const configured = keysFor("GROQ").length + keysFor("GEMINI").length;
  const limited = why.some((w) => /rate limit|429/.test(w));
  return { error: !configured ? "No AI key is set on the server." : limited ? "All configured AI keys are temporarily rate-limited. The system tried both providers; please retry shortly." : "The AI providers could not complete this request. " + [...new Set(why)].slice(0, 3).join("; "), why };
}
