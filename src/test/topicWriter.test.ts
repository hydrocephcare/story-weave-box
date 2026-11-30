import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth },
}));
vi.mock("@/lib/ompathAi", () => ({
  parseQuery: vi.fn(() => ({})),
  streamAnswer: vi.fn(async () => ""),
}));

import { writeTopicPage } from "@/lib/topicWriter";

describe("topic generation authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    auth.getSession.mockResolvedValue({
      data: { session: { access_token: "header.payload.signature" } },
      error: null,
    });
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      expect(headers.get("authorization")).toBe("Bearer header.payload.signature");
      expect(headers.get("x-neon-authorization")).toBe("Bearer header.payload.signature");
      return new Response(JSON.stringify({
        status: "published",
        saved: true,
        slug: "nephrotic-syndrome",
        name: "Nephrotic syndrome",
        page: { summary: "A sufficiently detailed summary.", sections: [] },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
  });

  it("uses the supported Neon Auth getSession API and forwards its access token", async () => {
    const result = await writeTopicPage({
      name: "Nephrotic syndrome",
      category: "Medicine",
      context: "Clinical overview",
    });

    expect(auth.getSession).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      status: "published",
      saved: true,
      slug: "nephrotic-syndrome",
    });
  });


  it("keeps an in-progress generation in the polling state", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ status: "generating", slug: "nephrotic-syndrome" }),
      { status: 202, headers: { "Content-Type": "application/json" } },
    )));

    const result = await writeTopicPage({
      name: "Nephrotic syndrome",
      category: "Medicine",
      context: "",
    });

    expect(result).toEqual({ status: "generating" });
  });

  it("allows a guest visitor to generate a public medical topic without an account", async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      expect(headers.has("authorization")).toBe(false);
      expect(headers.has("x-neon-authorization")).toBe(false);
      return new Response(JSON.stringify({
        status: "published",
        saved: true,
        slug: "nephrotic-syndrome",
        name: "Nephrotic syndrome",
        page: { summary: "A sufficiently detailed summary.", sections: [] },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }));

    const result = await writeTopicPage({
      name: "Nephrotic syndrome",
      category: "Medicine",
      context: "",
    });

    expect(auth.getSession).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ status: "published", saved: true, slug: "nephrotic-syndrome" });
  });
});
