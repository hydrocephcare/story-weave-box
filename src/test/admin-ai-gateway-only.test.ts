import { afterEach, describe, expect, it, vi } from "vitest";
import { askJson } from "../../api/_lib/llm.js";

const gatewayUrl = "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai";
const messages = [{ role: "user", content: "Create a concise curriculum outline." }];

afterEach(() => vi.unstubAllGlobals());

describe("admin AI stays inside the Supabase gateway", () => {
  it("routes an explicit Groq request through Supabase and verifies the provider", async () => {
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      expect(String(url)).toBe(gatewayUrl);
      const body = JSON.parse(String(init?.body || "{}"));
      expect(body.task).toBe("provider_call");
      expect(body.provider).toBe("groq");
      return new Response(JSON.stringify({ text: '{"ok":true}', providerUsed: "groq" }), {
        status: 200, headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await askJson(messages, { authToken: "test-neon-session", prefer: "groq" });
    expect(result.text).toBe('{"ok":true}');
    expect(result.provider).toBe("groq");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not call provider APIs directly when Supabase reports quota exhaustion", async () => {
    const fetchMock = vi.fn(async (url: string | URL) => {
      expect(String(url)).toBe(gatewayUrl);
      return new Response(JSON.stringify({ error: "provider quota exhausted" }), {
        status: 429, headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await askJson(messages, { authToken: "test-neon-session", prefer: "groq" });
    expect(result.error).toContain("resting");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("requires a valid session before making any AI request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await askJson(messages, { prefer: "groq" });
    expect(result.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a provider mismatch instead of silently accepting cross-provider fallback", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      text: '{"ok":true}', providerUsed: "other",
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await askJson(messages, { authToken: "test-neon-session", prefer: "groq" });
    expect(result.detail).toContain("different provider");
    expect(result.text).toBeUndefined();
  });
});
