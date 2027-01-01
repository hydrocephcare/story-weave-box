import { afterEach, describe, expect, it, vi } from "vitest";
import { askJson } from "../../api/_lib/llm.js";

const gatewayUrl = "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai";
const messages = [{ role: "user", content: "Draft an article" }];
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json" },
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("administrative AI gateway-only execution", () => {
  it("does not bypass a transient gateway outage with direct provider calls", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
      calls.push(String(input));
      return response({ error: "gateway unavailable" }, 503);
    }));

    const result = await askJson(messages, {
      prefer: "groq", authToken: "valid-neon-session",
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" },
    });

    expect(result.error).toContain("Nothing was changed");
    expect(result.detail).toContain("503");
    // the second service is asked too, and always through the gateway
    expect(calls).toEqual([gatewayUrl, gatewayUrl]);
  });

  it("never bypasses gateway authentication or entitlement failures", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
      calls.push(String(input));
      return response({ error: "Forbidden" }, 403);
    }));

    const result = await askJson(messages, {
      prefer: "groq", authToken: "valid-neon-session",
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" },
    });

    expect(result.status).toBe(403);
    expect(calls).toEqual([gatewayUrl]);
  });

  it("routes an explicit Gemini request through Supabase and accepts only Gemini", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init?: RequestInit) => {
      calls.push(String(input));
      const body = JSON.parse(String(init?.body || "{}"));
      expect(body.provider).toBe("gemini");
      return response({ text: '{"review":"passed"}', providerUsed: "gemini" });
    }));

    const result = await askJson(messages, {
      prefer: "gemini", authToken: "valid-neon-session",
    });

    expect(result).toMatchObject({ text: '{"review":"passed"}', provider: "gemini" });
    expect(calls).toEqual([gatewayUrl]);
  });

  it("asks the second service when the first one fails, and says which one answered", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
      calls.push(String(input));
      return calls.length === 1 ? response({ error: "busy" }, 503) : response({ text: '{"draft":"ok"}', providerUsed: "gemini" });
    }));

    const result = await askJson(messages, {
      prefer: "groq", authToken: "valid-neon-session",
    });

    expect(result).toMatchObject({ text: '{"draft":"ok"}', provider: "gemini" });
    expect(calls).toEqual([gatewayUrl, gatewayUrl]);
  });
});
