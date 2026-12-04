import { afterEach, describe, expect, it, vi } from "vitest";
import { askJson } from "../../api/_lib/llm.js";

const response = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("administrative AI provider fallback", () => {
  it("tries configured backup providers after a transient production gateway outage", async () => {
    vi.stubEnv("GROQ_API_KEYS", "cloudflare-groq-backup");
    vi.stubEnv("GEMINI_API_KEYS", "cloudflare-gemini-backup");
    vi.stubEnv("GROQ_CHAT_MODELS", "test-groq-model");
    vi.stubEnv("GEMINI_CHAT_MODELS", "test-gemini-model");
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
      calls.push(String(input));
      return response({ error: "gateway unavailable" }, 503);
    }));
    const result = await askJson([{ role: "user", content: "Draft an article" }], {
      prefer: "groq",
      authToken: "valid-neon-session",
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" },
    });
    expect(result.error).toContain("Supabase AI temporarily unavailable");
    expect(calls[0]).toContain("supabase.co/functions/v1/ompath-ai");
    expect(calls.some((url) => url.includes("api.groq.com"))).toBe(true);
    expect(calls.some((url) => url.includes("generativelanguage.googleapis.com"))).toBe(true);
  });

  it("never bypasses gateway authentication or entitlement failures", async () => {
    vi.stubEnv("GROQ_API_KEYS", "must-not-run");
    vi.stubEnv("GEMINI_API_KEYS", "must-not-run");
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
      calls.push(String(input));
      return response({ error: "Forbidden" }, 403);
    }));
    const result = await askJson([{ role: "user", content: "Draft an article" }], {
      prefer: "groq",
      authToken: "valid-neon-session",
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" },
    });
    expect(result.error).toContain("Supabase AI gateway rejected this request");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("supabase.co/functions/v1/ompath-ai");
  });

  it("tries every numbered Groq key before using Gemini", async () => {
    vi.stubEnv("GROQ_API_KEYS", "");
    vi.stubEnv("GROQ_API_KEY", "");
    for (let i = 1; i <= 21; i++) vi.stubEnv("GROQ_API_KEY_" + i, "");
    vi.stubEnv("GROQ_API_KEY_1", "groq-numbered-a");
    vi.stubEnv("GROQ_API_KEY_2", "groq-numbered-b");
    vi.stubEnv("GEMINI_API_KEYS", "gemini-fallback-a,gemini-fallback-b");
    vi.stubEnv("GROQ_CHAT_MODELS", "test-groq-model");
    vi.stubEnv("GEMINI_CHAT_MODELS", "test-gemini-model");
    const tried: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("api.groq.com")) {
        tried.push(String((init?.headers as Record<string, string>)?.Authorization || ""));
        return response({ error: "rate limited" }, 429);
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        return response({ candidates: [{ content: { parts: [{ text: "Gemini recovered the task" }] } }] });
      }
      throw new Error("Unexpected URL: " + url);
    }));
    const result = await askJson([{ role: "user", content: "Draft an article" }], { prefer: "groq" });
    expect(tried).toHaveLength(2);
    expect(new Set(tried)).toEqual(new Set(["Bearer groq-numbered-a", "Bearer groq-numbered-b"]));
    expect(result.text).toBe("Gemini recovered the task");
    expect(result.provider).toBe("gemini");
  });

  it("tries every Gemini key before using Groq", async () => {
    vi.stubEnv("GEMINI_API_KEYS", "gemini-primary-a,gemini-primary-b,gemini-primary-c");
    vi.stubEnv("GEMINI_API_KEY", "");
    for (let i = 1; i <= 21; i++) vi.stubEnv("GEMINI_API_KEY_" + i, "");
    vi.stubEnv("GROQ_API_KEYS", "groq-fallback-a,groq-fallback-b");
    vi.stubEnv("GEMINI_CHAT_MODELS", "test-gemini-model");
    vi.stubEnv("GROQ_CHAT_MODELS", "test-groq-model");
    const tried: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("generativelanguage.googleapis.com")) {
        tried.push(String((init?.headers as Record<string, string>)?.["x-goog-api-key"] || ""));
        return response({ error: "quota exceeded" }, 429);
      }
      if (url.includes("api.groq.com")) {
        return response({ choices: [{ message: { content: "Groq recovered the task" } }] });
      }
      throw new Error("Unexpected URL: " + url);
    }));
    const result = await askJson([{ role: "user", content: "Review this article" }], { prefer: "gemini" });
    expect(tried).toHaveLength(3);
    expect(new Set(tried)).toEqual(new Set(["gemini-primary-a", "gemini-primary-b", "gemini-primary-c"]));
    expect(result.text).toBe("Groq recovered the task");
    expect(result.provider).toBe("groq");
  }, 15000);
});
