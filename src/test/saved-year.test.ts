import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@neondatabase/serverless", () => ({ neon: () => ({ query: (text: string, args: unknown[]) => { calls.push([text, args]); return Promise.resolve(Array.from({ length: 41 }, (_, i) => ({ id: String(i) }))); } }) }));
const calls: [string, unknown[]][] = [];

describe("study without internet", () => {
  beforeEach(() => { localStorage.clear(); calls.length = 0; });

  it("finds a row by every kind of link to it", async () => {
    const { linkNames } = await import("@/lib/savedYear");
    expect(linkNames({ id: "ABC", slug: "heart-failure-1a2b3c4d", title: "Heart Failure & Shock" })).toEqual(["abc", "heart-failure-1a2b3c4d", "heart-failure", "heart-failure-and-shock"]);
  });
  it("uses the live answer when there is one, and the error when nothing is saved", async () => {
    const { orSaved } = await import("@/lib/savedYear");
    expect(await orSaved("articles", "x", async () => ({ id: "1" }))).toEqual({ id: "1" });
    await expect(orSaved("articles", "x", async () => { throw new Error("down"); })).rejects.toThrow("down");
  });
  it("remembers who is signed in without keeping any key", async () => {
    const { offlineUser, rememberUser } = await import("@/lib/offlineUser");
    rememberUser({ id: "u1", email: "a@b.c", user_metadata: { name: "Test", secret: "x" }, app_metadata: { token: "t" } } as never);
    expect(offlineUser()?.id).toBe("u1");
    expect(JSON.stringify(localStorage)).not.toMatch(/secret|token/);
    rememberUser(null);
    expect(offlineUser()).toBeNull();
  });
  it("the download address refuses anything but a year of public rows", async () => {
    process.env.DATABASE_URL = "postgres://test";
    vi.stubGlobal("caches", { default: { match: async () => undefined, put: async () => undefined } });
    const { onRequestGet } = await import("../../functions/api/offline.js");
    const ask = (q: string) => onRequestGet({ request: new Request("https://x.test/api/offline?" + q) }) as Promise<Response>;
    for (const q of ["year=7&kind=articles", "year=1&kind=payments", "year=1&kind=constructor", "year=1&kind=articles&page=-1", "year=1;drop&kind=articles"]) expect((await ask(q)).status, q).toBe(400);
    expect(calls).toHaveLength(0);
    const ok = await (await ask("year=4&kind=articles&page=2")).json();
    expect(ok.more).toBe(true); expect(ok.rows).toHaveLength(40);
    expect(calls[0][0]).toMatch(/WHERE published AND deleted_at IS NULL/); expect(calls[0][0]).toMatch(/password_protected IS NOT TRUE/); expect(calls[0][0]).not.toContain("access_password");
    expect(calls[0][1]).toEqual(["%Year 4%"]);
    vi.unstubAllGlobals();
  });
});
