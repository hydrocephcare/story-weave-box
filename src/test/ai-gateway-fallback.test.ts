import { afterEach, describe, expect, it, vi } from "vitest";
import { askJson } from "../../api/_lib/llm.js";

const gatewayUrl = "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai";

afterEach(() => vi.unstubAllGlobals());

describe("admin AI gateway failure handling", () => {
  it("returns a controlled error when the gateway is temporarily unavailable", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      error: "temporarily unavailable",
    }), { status: 503, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await askJson([{ role: "user", content: "test" }], {
      authToken: "valid-admin-session", prefer: "groq",
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" },
    });

    expect(result.error).toContain("Supabase AI gateway (503)");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(gatewayUrl);
  });

  it("does not bypass authentication or entitlement failures", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      error: "unauthorised",
    }), { status: 403, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await askJson([{ role: "user", content: "test" }], {
      authToken: "invalid-session", prefer: "groq",
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" },
    });

    expect(result.error).toContain("Supabase AI gateway (403)");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(gatewayUrl);
  });

  it("does not call the gateway without a valid session", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await askJson([{ role: "user", content: "test" }], {
      env: { OMPATH_SUPABASE_AI_REQUIRED: "true" }, prefer: "groq",
    });

    expect(result.error).toContain("valid session");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
