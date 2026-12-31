import { afterEach, describe, expect, it, vi } from "vitest";
import { handleGuestData } from "../../functions/_lib/dataApiCache";

vi.mock("@/lib/here", () => ({ openSite: true, hereSite: "health", frontPage: "/health" }));
const withToken = vi.fn(async () => new Response("[]"));
vi.mock("@neondatabase/neon-js", () => ({ SupabaseAuthAdapter: () => ({}), createClient: () => ({ fetch: withToken, ask(this: { fetch: typeof fetch }, url: string, init?: RequestInit) { return this.fetch(url, init); } }) }));
afterEach(() => vi.unstubAllGlobals());

describe("data for the sites without sign-in", () => {
  it("the page asks its own address and never waits for a token", async () => {
    const direct = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response("{}")); vi.stubGlobal("fetch", direct);
    const { supabase } = await import("@/integrations/supabase/client"), { NEON_DATA_API_URL } = await import("@/lib/neon-config");
    await (supabase as unknown as { ask: (u: string, i: RequestInit) => Promise<Response> }).ask(`${NEON_DATA_API_URL}/rpc/track_visit`, { method: "POST", body: '{"p_path":"/health"}', headers: { authorization: "Bearer x" } });
    expect(withToken).not.toHaveBeenCalled();
    expect(String(direct.mock.calls[0][0])).toBe(`${location.origin}/api/guest-data/rpc/track_visit`);
    expect(direct.mock.calls[0][1]?.body).toContain("/health");
    expect((direct.mock.calls[0][1]?.headers as Headers).get("authorization")).toBeNull();
  });
  it("the server asks as a guest, whatever token was sent, and changes no table", async () => {
    const up = vi.fn(async (url: unknown, _init?: RequestInit) => new Response(String(url).includes("/token/anonymous") ? '{"token":"guest"}' : "[]")); vi.stubGlobal("fetch", up);
    const ask = (path: string, init?: RequestInit) => handleGuestData(new Request(`https://health.ompathstudy.com/api/guest-data/${path}`, init));
    expect((await ask("rpc/track_visit", { method: "POST", body: "{}", headers: { authorization: "Bearer admin" } })).status).toBe(200);
    expect((up.mock.calls.at(-1)?.[1]?.headers as Headers).get("authorization")).toBe("Bearer guest");
    expect((await ask("articles?select=id")).status).toBe(200);
    expect((await ask("articles", { method: "POST", body: "{}" })).status).toBe(405);
    expect((await ask("articles", { method: "DELETE" })).status).toBe(405);
    expect((await ask("../auth/x")).status).toBe(404);
    expect((await ask("a/b")).status).toBe(404);
  });
});
