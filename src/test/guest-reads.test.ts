import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rememberSignedIn } from "@/lib/signedInFlag";

const withToken = vi.fn(async () => new Response("[]", { status: 200 }));
vi.mock("@neondatabase/neon-js", () => ({
  SupabaseAuthAdapter: () => ({}),
  createClient: () => ({ fetch: withToken, get(this: { fetch: typeof fetch }, url: string) { return this.fetch(url); } }),
}));
const BASE = async () => (await import("@/lib/neon-config")).NEON_DATA_API_URL;
const read = async (path: string) => { const { supabase } = await import("@/integrations/supabase/client"); return (supabase as unknown as { get: (u: string) => Promise<Response> }).get(`${await BASE()}/${path}`); };

describe("guests get public lists without waiting for the sign-in check", () => {
  const direct = vi.fn(async (_url: unknown) => new Response("[1]", { status: 200 }));
  beforeEach(() => { localStorage.clear(); withToken.mockClear(); direct.mockClear(); vi.stubGlobal("fetch", direct); });
  afterEach(() => vi.unstubAllGlobals());

  it("asks our own copy at once for a published list", async () => {
    expect(await (await read("stories?select=id&published=eq.true")).text()).toBe("[1]");
    expect(String(direct.mock.calls[0][0])).toContain("/api/data-cache/");
    expect(withToken).not.toHaveBeenCalled();
  });
  it("keeps the token for drafts, personal rows and signed-in people", async () => {
    await read("stories?select=id"); await read("profiles?select=id");
    rememberSignedIn(true);
    await read("mcq_sets?select=id&published=eq.true");
    expect(withToken).toHaveBeenCalledTimes(3);
    expect(direct).not.toHaveBeenCalled();
  });
  it("falls back to the token when our copy refuses", async () => {
    direct.mockResolvedValueOnce(new Response("{}", { status: 401 }));
    await read("essays?select=id&published=eq.true");
    expect(withToken).toHaveBeenCalledTimes(1);
  });
});
