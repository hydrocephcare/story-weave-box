import { describe, expect, it, vi } from "vitest";
import { askGeminiModel } from "../../supabase/functions/_shared/topicAi.js";
import { checkContent } from "../../supabase/functions/_shared/contentCheck.js";

describe("independent clinical review with cross-provider recovery", () => {
  it("prefers Gemini when Gemini credentials are available", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: '{"verdict":"ok","issues":[]}' }] } }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const result = await askGeminiModel("Review this medical note", {
      env: { GEMINI_API_KEYS: "gemini-test-key", GROQ_API_KEYS: "groq-test-key" },
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("generativelanguage.googleapis.com");
    expect(new Headers(fetchImpl.mock.calls[0][1]?.headers).get("x-goog-api-key")).toBe("gemini-test-key");
    expect(result.providerUsed || "gemini").toBe("gemini");
  });

  it("uses Groq when Gemini review credentials are missing", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"verdict":"ok","issues":[]}' } }] }), text: async () => "" }),
    );

    const result = await askGeminiModel("Review this medical note", {
      env: { GROQ_API_KEYS: "groq-fallback-key" },
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalled();
    expect(String(fetchImpl.mock.calls[0][0])).toContain("api.groq.com");
    expect(result.text).toContain('"verdict":"ok"');
    expect(result.providerUsed).toBe("groq");
  });

  it("routes content checks through Gemini first when it is available", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: '{"verdict":"ok","issues":[]}' }] } }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const result = await checkContent({
      title: "Asthma",
      text: "Asthma is a chronic inflammatory airway disease.",
      env: { GEMINI_API_KEYS: "gemini-test-key", GROQ_API_KEYS: "groq-test-key" },
      fetchImpl,
    });

    expect(result.validated).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("generativelanguage.googleapis.com");
  });
});
