import { describe, expect, it, vi } from "vitest";
import { askGeminiModel } from "../../supabase/functions/_shared/topicAi.js";
import { checkContent } from "../../supabase/functions/_shared/contentCheck.js";

describe("independent clinical review keeps provider roles separate", () => {
  it("can call Gemini directly when explicitly requested", async () => {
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

  it("allows the generic model router to use Groq when Gemini is unavailable", async () => {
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

  it("routes content checks through Gemini even when Groq is also configured", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: '{"issues":[]}' }] } }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const result = await checkContent({
      title: "Asthma",
      text: "Asthma is a chronic inflammatory airway disease.",
      env: { GEMINI_API_KEYS: "gemini-test-key", GROQ_API_KEYS: "groq-test-key" },
      fetchImpl,
    });

    expect(result.validated).toBe(true);
    expect(result.provider).toBe("gemini");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("generativelanguage.googleapis.com");
  });

  it("uses the Supabase gateway with provider=gemini when running from Cloudflare", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) =>
      new Response(JSON.stringify({ text: '{"issues":[]}', model: "gemini-3.8-flash", providerUsed: "gemini" }), {
        status: 200, headers: { "Content-Type": "application/json" },
      }),
    );
    const result = await checkContent({
      title: "Asthma",
      text: "Asthma is a chronic inflammatory airway disease.",
      env: {
        OMPATH_SUPABASE_AI_REQUIRED: "true",
        OMPATH_SUPABASE_AI_URL: "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai",
        OMPATH_SUPABASE_AI_TOKEN: "workflow-token",
        OMPATH_SUPABASE_AI_AUTH_KIND: "github",
      },
      fetchImpl,
    });
    expect(result.validated).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("supabase.co/functions/v1/ompath-ai");
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body)).provider).toBe("gemini");
  });

  it("does not substitute Groq when Gemini clinical review is unavailable", async () => {
    const fetchImpl = vi.fn();
    await expect(checkContent({
      title: "Asthma",
      text: "Asthma is a chronic inflammatory airway disease.",
      env: { GROQ_API_KEYS: "groq-only-key" },
      fetchImpl,
    })).rejects.toThrow("Gemini review is not configured");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

import { checkContent as checkGatewayContent } from "../../supabase/functions/ompath-ai/contentCheck.js";

describe("deployed ompath-ai reviewer stays Gemini-only", () => {
  it("uses Gemini directly in the Edge Function copy, not the Groq drafting provider", async () => {
    const fetchImpl = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: '{"verdict":"ok","issues":[]}' }] } }],
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );

    const result = await checkGatewayContent({
      title: "Asthma",
      text: "Asthma is a chronic inflammatory airway disease.",
      env: { GEMINI_API_KEYS: "gemini-edge-test-key", GROQ_API_KEYS: "groq-draft-only-key" },
      fetchImpl,
    });

    expect(result.validated).toBe(true);
    expect(result.provider).toBe("gemini");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0][0])).toContain("generativelanguage.googleapis.com");
  });

  it("holds review when Gemini is unavailable even if Groq drafting is configured", async () => {
    const fetchImpl = vi.fn();
    await expect(checkGatewayContent({
      title: "Asthma",
      text: "Asthma is a chronic inflammatory airway disease.",
      env: { GROQ_API_KEYS: "groq-draft-only-key" },
      fetchImpl,
    })).rejects.toThrow("Gemini review is not configured");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
