import { describe, expect, it } from "vitest";
import { askGeminiModel, askGroqModel, parseProviderKeys, providerKeys } from "../../supabase/functions/_shared/topicAi.js";
import { parseProviderKeyEnv } from "../../api/_lib/llm.js";

const json = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  text: async () => JSON.stringify(body),
});

describe("AI provider key rotation and cross-provider recovery", () => {
  it("admin AI client reads both numbered key naming styles up to 100", () => {
    expect(parseProviderKeyEnv({
      GROQ_API_KEY: "g-primary",
      GROQ_API_KEY1: "g-compact-1",
      GROQ_API_KEY_2: "g-underscore-2",
      GROQ_API_KEY100: "g-compact-100",
      GEMINI_API_KEYS: '["m-one","m-two"]',
      GEMINI_API_KEY3: "m-compact-3",
    }, "GROQ")).toEqual(["g-primary", "g-compact-1", "g-underscore-2", "g-compact-100"]);
    expect(parseProviderKeyEnv({
      GEMINI_API_KEYS: '["m-one","m-two"]',
      GEMINI_API_KEY3: "m-compact-3",
    }, "GEMINI")).toEqual(["m-one", "m-two", "m-compact-3"]);
  });

  it("parses and deduplicates comma-separated, whitespace-separated and JSON-array key lists", () => {
    expect(parseProviderKeys('["g-a","g-b"]', "g-b", "g-c, g-d")).toEqual([
      "g-a", "g-b", "g-c", "g-d",
    ]);
  });

  it("loads the unnumbered key and every numbered key suffix, including suffix 1", () => {
    expect(providerKeys({
      GROQ_API_KEY: "groq-main",
      GROQ_API_KEY_1: "groq-one",
      GROQ_API_KEY_2: "groq-two",
      GROQ_API_KEY_3: "groq-three",
      GROQ_API_KEY4: "groq-compact-four",
    }, "GROQ")).toEqual(["groq-main", "groq-one", "groq-two", "groq-three", "groq-compact-four"]);
    expect(providerKeys({
      GEMINI_API_KEY: "gemini-main",
      GEMINI_API_KEY_1: "gemini-one",
      GEMINI_API_KEY_2: "gemini-two",
      GEMINI_API_KEY3: "gemini-compact-three",
    }, "GEMINI")).toEqual(["gemini-main", "gemini-one", "gemini-two", "gemini-compact-three"]);
    expect(providerKeys({
      XAI_API_KEY: "xai-main",
      XAI_API_KEY_1: "xai-one",
      XAI_API_KEY2: "xai-compact-two",
    }, "XAI")).toEqual(["xai-main", "xai-one", "xai-compact-two"]);
  });
  it("loads all nine compact Groq keys for generation and review", () => {
    const env = Object.fromEntries(Array.from({ length: 9 }, (_, index) => [
      "GROQ_API_KEY" + (index + 1), "groq-key-" + (index + 1),
    ]));
    expect(providerKeys(env, "GROQ")).toEqual(
      Array.from({ length: 9 }, (_, index) => "groq-key-" + (index + 1)),
    );
  });

  it("tries every Groq key before falling back to Gemini", async () => {
    const triedGroq: string[] = [];
    const fetchImpl = async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target.includes("api.groq.com")) {
        triedGroq.push(String((init?.headers as Record<string, string>)?.Authorization || ""));
        return json({ error: { message: "rate limit" } }, 429);
      }
      if (target.includes("generativelanguage.googleapis.com")) {
        return json({ candidates: [{ content: { parts: [{ text: "reviewed fallback" }] } }] });
      }
      throw new Error("Unexpected provider URL: " + target);
    };
    const result = await askGroqModel("test prompt", {
      env: {
        GROQ_API_KEYS: "groq-a,groq-b,groq-c",
        GEMINI_API_KEYS: "gemini-a,gemini-b",
        GROQ_MODELS: "test-groq-model",
        GEMINI_MODELS: "test-gemini-model",
      },
      fetchImpl,
      timeoutMs: 1000,
    });
    expect(triedGroq).toHaveLength(3);
    expect(new Set(triedGroq)).toEqual(new Set(["Bearer groq-a", "Bearer groq-b", "Bearer groq-c"]));
    expect(result.text).toBe("reviewed fallback");
    expect(result.providerUsed).toBe("gemini");
    expect(result.fallbackFrom).toBe("groq");
  });

  it("tries every Gemini key before falling back to Groq", async () => {
    const triedGemini: string[] = [];
    const fetchImpl = async (url: string | URL, init?: RequestInit) => {
      const target = String(url);
      if (target.includes("generativelanguage.googleapis.com")) {
        triedGemini.push(String((init?.headers as Record<string, string>)?.["x-goog-api-key"] || ""));
        return json({ error: { message: "quota exceeded" } }, 429);
      }
      if (target.includes("api.groq.com")) {
        return json({ choices: [{ message: { content: "groq fallback" } }] });
      }
      throw new Error("Unexpected provider URL: " + target);
    };
    const result = await askGeminiModel("test prompt", {
      env: {
        GEMINI_API_KEYS: "gemini-c,gemini-d,gemini-e",
        GROQ_API_KEYS: "groq-f,groq-g",
        GEMINI_MODELS: "test-gemini-model",
        GROQ_MODELS: "test-groq-model",
      },
      fetchImpl,
      timeoutMs: 1000,
    });
    expect(triedGemini).toHaveLength(3);
    expect(new Set(triedGemini)).toEqual(new Set(["gemini-c", "gemini-d", "gemini-e"]));
    expect(result.text).toBe("groq fallback");
    expect(result.providerUsed).toBe("groq");
    expect(result.fallbackFrom).toBe("gemini");
  });
});
