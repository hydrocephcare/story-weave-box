import { afterEach, describe, expect, it, vi } from "vitest";
import { askJson } from "../../api/_lib/llm.js";

const originalGroq = process.env.GROQ_API_KEYS;
const originalGroqModels = process.env.GROQ_CHAT_MODELS;
const originalGemini = process.env.GEMINI_API_KEYS;
const originalGeminiModels = process.env.GEMINI_CHAT_MODELS;

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalGroq === undefined) delete process.env.GROQ_API_KEYS; else process.env.GROQ_API_KEYS = originalGroq;
  if (originalGroqModels === undefined) delete process.env.GROQ_CHAT_MODELS; else process.env.GROQ_CHAT_MODELS = originalGroqModels;
  if (originalGemini === undefined) delete process.env.GEMINI_API_KEYS; else process.env.GEMINI_API_KEYS = originalGemini;
  if (originalGeminiModels === undefined) delete process.env.GEMINI_CHAT_MODELS; else process.env.GEMINI_CHAT_MODELS = originalGeminiModels;
});

describe("production AI gateway fallback", () => {
  it("uses a server-side Groq key after a transient Supabase gateway failure", async () => {
    process.env.GROQ_API_KEYS = "test-groq-key";
    process.env.GROQ_CHAT_MODELS = "test-model";
    delete process.env.GEMINI_API_KEYS;
    delete process.env.GEMINI_CHAT_MODELS;
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("supabase.co/functions/v1/ompath-ai")) {
        return new Response(JSON.stringify({ error: "temporarily unavailable" }), { status: 503 });
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: "{\\\"ok\\\":true}" } }] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await askJson([{ role: "user", content: "test" }], {
      authToken: "valid-admin-session",
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" },
      prefer: "groq",
      maxTokens: 100,
    });
    expect(result).toMatchObject({ text: "{\\\"ok\\\":true}", provider: "groq" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not bypass authentication or entitlement failures", async () => {
    process.env.GROQ_API_KEYS = "test-groq-key";
    process.env.GROQ_CHAT_MODELS = "test-model";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: "unauthorised" }), { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await askJson([{ role: "user", content: "test" }], {
      authToken: "invalid-session",
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" },
      prefer: "groq",
    });
    expect(result.error).toContain("rejected this request");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });


  it("does not bypass provider daily token quotas with backup keys", async () => {
    process.env.GROQ_API_KEYS = "test-groq-key";
    process.env.GROQ_CHAT_MODELS = "test-model";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      error: "Rate limit reached for tokens per day (TPD): Limit 200000, Used 198250, Requested 4000.",
    }), { status: 429, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await askJson([{ role: "user", content: "test" }], {
      authToken: "valid-admin-session",
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" },
      prefer: "groq",
      maxTokens: 100,
    });
    expect(result.error).toContain("rejected this request");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not bypass Gemini current-quota errors with Groq backup keys", async () => {
    process.env.GEMINI_API_KEYS = "test-gemini-key";
    process.env.GEMINI_CHAT_MODELS = "test-gemini-model";
    process.env.GROQ_API_KEYS = "test-groq-key";
    process.env.GROQ_CHAT_MODELS = "test-groq-model";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      error: "You exceeded your current quota, please check your plan and billing details.",
    }), { status: 429, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await askJson([{ role: "user", content: "test" }], {
      authToken: "valid-admin-session",
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" },
      prefer: "gemini",
      maxTokens: 100,
    });
    expect(result.error).toContain("rejected this request");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not call providers when the required gateway has no session", async () => {
    process.env.GROQ_API_KEYS = "test-groq-key";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await askJson([{ role: "user", content: "test" }], {
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" },
      prefer: "groq",
    });
    expect(result.error).toContain("valid session");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
