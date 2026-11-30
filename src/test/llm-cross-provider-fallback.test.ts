import { afterEach, describe, expect, it, vi } from "vitest";
import { askJson } from "../../api/_lib/llm.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("administrative AI provider fallback", () => {
  it("tries every numbered Groq key before using Gemini", async () => {
    vi.stubEnv("GROQ_API_KEYS", "");
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY_2", "groq-numbered-a");
    vi.stubEnv("GROQ_API_KEY_3", "groq-numbered-b");
    vi.stubEnv("GEMINI_API_KEYS", "gemini-fallback-a,gemini-fallback-b");
    vi.stubEnv("GROQ_CHAT_MODELS", "test-groq-model");
    vi.stubEnv("GEMINI_CHAT_MODELS", "test-gemini-model");
    const tried: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("api.groq.com")) {
        tried.push(String((init?.headers as Record<string, string>)?.Authorization || ""));
        return new Response("rate limited", { status: 429 });
      }
      if (url.includes("generativelanguage.googleapis.com")) {
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Gemini recovered the task" }] } }] }), { status: 200 });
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
    vi.stubEnv("GROQ_API_KEYS", "groq-fallback-a,groq-fallback-b");
    vi.stubEnv("GEMINI_CHAT_MODELS", "test-gemini-model");
    vi.stubEnv("GROQ_CHAT_MODELS", "test-groq-model");
    const tried: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("generativelanguage.googleapis.com")) {
        tried.push(String((init?.headers as Record<string, string>)?.["x-goog-api-key"] || ""));
        return new Response("quota exceeded", { status: 429 });
      }
      if (url.includes("api.groq.com")) {
        return new Response(JSON.stringify({ choices: [{ message: { content: "Groq recovered the task" } }] }), { status: 200 });
      }
      throw new Error("Unexpected URL: " + url);
    }));
    const result = await askJson([{ role: "user", content: "Review this article" }], { prefer: "gemini" });
    expect(tried).toHaveLength(3);
    expect(new Set(tried)).toEqual(new Set(["gemini-primary-a", "gemini-primary-b", "gemini-primary-c"]));
    expect(result.text).toBe("Groq recovered the task");
    expect(result.provider).toBe("groq");
  });
});
