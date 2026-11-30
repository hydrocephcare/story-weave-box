import { describe, expect, it, vi } from "vitest";
import { createNeonPublicDataApi } from "../../api/_lib/neonPublicDataApi.js";

const AUTH_URL = "https://auth.example.test/neondb/auth";
const DATA_URL = "https://data.example.test/neondb/rest/v1/mcq_sets";

function tokenResponse(token: string, expiresAt: number) {
  return new Response(JSON.stringify({ token, expires_at: expiresAt }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("Neon public Data API authentication", () => {
  it("obtains an anonymous JWT and sends it as a bearer token", async () => {
    const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ input, init });
      return calls.length === 1
        ? tokenResponse("anonymous-jwt", 2_000_000_000)
        : new Response("[]", { status: 200 });
    }) as unknown as typeof fetch;
    const client = createNeonPublicDataApi({ authUrl: AUTH_URL, origin: "https://www.ompathstudy.com", fetchImpl });

    const response = await client.fetch(DATA_URL, { method: "GET" });

    expect(response.status).toBe(200);
    expect(calls[0].input).toBe(AUTH_URL + "/token/anonymous");
    expect(calls[0].init?.method).toBe("GET");
    expect(new Headers(calls[0].init?.headers).get("Origin")).toBe("https://www.ompathstudy.com");
    expect(calls[1].input).toBe(DATA_URL);
    expect(new Headers(calls[1].init?.headers).get("Authorization")).toBe("Bearer anonymous-jwt");
  });

  it("reuses a valid token across requests in the same isolate", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(tokenResponse("cached-jwt", 2_000_000_000))
      .mockResolvedValue(new Response("[]", { status: 200 })) as unknown as typeof fetch;
    const client = createNeonPublicDataApi({ authUrl: AUTH_URL, fetchImpl });

    await client.fetch(DATA_URL);
    await client.fetch(DATA_URL);

    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("refreshes the token before its expiry window", async () => {
    let now = 1_900_000_000_000;
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(tokenResponse("first-jwt", now / 1000 + 120))
      .mockResolvedValueOnce(new Response("[]", { status: 200 }))
      .mockResolvedValueOnce(tokenResponse("second-jwt", now / 1000 + 3600))
      .mockResolvedValueOnce(new Response("[]", { status: 200 })) as unknown as typeof fetch;
    const client = createNeonPublicDataApi({ authUrl: AUTH_URL, fetchImpl, now: () => now });

    await client.fetch(DATA_URL);
    now += 70_000;
    await client.fetch(DATA_URL);

    expect(fetchImpl).toHaveBeenCalledTimes(4);
    expect(new Headers((fetchImpl as any).mock.calls[3][1].headers).get("Authorization")).toBe("Bearer second-jwt");
  });

  it("fails clearly when Neon cannot issue an anonymous token", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("unauthorized", { status: 401 })) as unknown as typeof fetch;
    const client = createNeonPublicDataApi({ authUrl: AUTH_URL, fetchImpl });

    await expect(client.fetch(DATA_URL)).rejects.toThrow("Neon anonymous-token request failed (401)");
  });
});
