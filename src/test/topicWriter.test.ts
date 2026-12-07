import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth },
}));
vi.mock("@/lib/ompathAi", () => ({
  parseQuery: vi.fn(() => ({})),
  streamAnswer: vi.fn(async () => ""),
}));

import { writeTopicPage, topicWriteStatus, clearAiWriteCooldown } from "@/lib/topicWriter";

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

describe("broken API route handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  });

  it("fails fast when the AI route itself returns a non-JSON 404 instead of retrying it", async () => {
    const fetchMock = vi.fn(async () => new Response("<html>Not Found</html>", {
      status: 404,
      headers: { "Content-Type": "text/html" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await writeTopicPage({ name: "Laboratory testing", category: "Medicine", context: "" });

    expect(result).toEqual({ status: "failed" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("reports the publication status as failed when the status route itself is gone", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>Not Found</html>", {
      status: 404,
      headers: { "Content-Type": "text/html" },
    })));

    await expect(topicWriteStatus("laboratory-testing")).resolves.toEqual({ status: "failed" });
  });

  it("keeps waiting when the status endpoint answers a JSON 404 for a page that is not published yet", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ status: "missing" }),
      { status: 404, headers: { "Content-Type": "application/json" } },
    )));

    await expect(topicWriteStatus("laboratory-testing")).resolves.toEqual({ status: "generating" });
  });
});

describe("writer failure handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
  });

  it("treats a gateway crash without a known status as a hard failure and pauses later writes", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ message: "Function failed" }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await writeTopicPage({ name: "Laboratory testing", category: "Medicine", context: "" });
    expect(result).toEqual({ status: "failed" });
    expect(fetchMock).toHaveBeenCalledOnce();

    // The cool-down spares the next topic page from re-hitting the dead writer...
    const second = await writeTopicPage({ name: "Shoulder dystocia", category: "Medicine", context: "" });
    expect(second).toEqual({ status: "paused" });
    expect(fetchMock).toHaveBeenCalledOnce();

    // ...until the reader explicitly asks again.
    clearAiWriteCooldown();
    const third = await writeTopicPage({ name: "Shoulder dystocia", category: "Medicine", context: "" });
    expect(third).toEqual({ status: "failed" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("still treats a rate-limit answer as busy", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ status: "busy", retryAfterMs: 5000 }),
      { status: 503, headers: { "Content-Type": "application/json" } },
    )));

    await expect(writeTopicPage({ name: "Laboratory testing", category: "Medicine", context: "" })).resolves.toEqual({ status: "busy" });
  });

  it("stops waiting after a second consecutive missing-status answer", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ status: "missing" }),
      { status: 404, headers: { "Content-Type": "application/json" } },
    )));

    await expect(topicWriteStatus("shoulder-dystocia")).resolves.toEqual({ status: "generating" });
    await expect(topicWriteStatus("shoulder-dystocia")).resolves.toEqual({ status: "failed" });
    await expect(topicWriteStatus("shoulder-dystocia")).resolves.toEqual({ status: "failed" });
  });
});
