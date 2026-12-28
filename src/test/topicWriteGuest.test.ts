import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  sql: vi.fn(),
  neon: vi.fn(),
}));

vi.mock("@neondatabase/serverless", () => ({
  neon: mocks.neon,
}));
vi.stubGlobal("fetch", mocks.fetch);

vi.stubEnv("DATABASE_URL", "postgres://guest-topic-test");
const { default: handler } = await import("../../api/_lib/topicWrite.js");

const section = (n: number) => ({
  h: "Clinical section " + n,
  p: "This explanatory paragraph establishes the clinical or scientific concept and explains its relevance to the topic in a clear and accurate way.",
  b: [
    "A distinct mechanism or defining feature is explained with its clinical relevance.",
    "A second important point is described and linked to interpretation or practical application.",
    "A third point explains a relevant limitation, complication or decision in context.",
    "A fourth point links the topic to a practical clinical decision, monitoring requirement or important safety consideration.",
  ],
});
const page = {
  medical: true,
  title: "Nephrotic syndrome",
  clinicalScope: "Nephrotic syndrome in adults and children, with clinical assessment and management principles.",
  summary: "Nephrotic syndrome is a clinical condition characterised by heavy proteinuria and its systemic consequences. This summary introduces the disease and its diagnostic and management implications.",
  sections: Array.from({ length: 10 }, (_, i) => section(i + 1)),
  exam: Array.from({ length: 8 }, (_, i) => "Clinical question " + (i + 1) + " — explain the reasoning and model answer."),
  faq: Array.from({ length: 3 }, (_, i) => ({ q: "Useful clinical question " + (i + 1) + "?", a: "A substantive answer explaining the concept, its clinical relevance and the important management implications." })),
  mcqs: Array.from({ length: 8 }, (_, i) => ({ q: "Clinical question " + (i + 1) + " about nephrotic syndrome", o: ["A", "B", "C", "D", "E"], a: i % 5, e: "This is the correct answer because it follows the established clinical evidence and mechanism." })),
  saqs: Array.from({ length: 3 }, (_, i) => ({ q: "Short-answer question " + (i + 1), marks: 5, answer: "A structured model answer explaining the key clinical principles, diagnostic approach and management in sufficient detail." })),
  essays: [{ q: "Discuss nephrotic syndrome.", marks: 20, answer: "A comprehensive model essay covering definition, causes, pathophysiology, clinical features, investigations, management, complications and follow-up." }],
  aiReview: { status: "passed", model: "gemini-review", issues: [] },
  model: "groq-generation",
};

function responseRecorder() {
  return {
    statusCode: 0,
    body: null as any,
    headers: {} as Record<string, string>,
    setHeader(name: string, value: string) { this.headers[name] = value; return this; },
    status(code: number) { this.statusCode = code; return this; },
    json(value: any) { this.body = value; return this; },
  };
}

describe("public guest topic generation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.neon.mockReturnValue(mocks.sql);
    mocks.fetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: "generated", page }) });
    mocks.sql.mockImplementation((strings: TemplateStringsArray) => {
      const query = strings.join(" ");
      if (query.includes("SELECT status, content")) return Promise.resolve([]);
      if (query.includes("SELECT count(*)")) return Promise.resolve([{ total: 0 }]);
      if (query.includes("INSERT INTO public.topic_pages")) return Promise.resolve([{ slug: "nephrotic-syndrome" }]);
      if (query.includes("SELECT public.publish_topic_page")) return Promise.resolve([{ result: { ok: true, existing: false } }]);
      if (query.includes("SET content =")) return Promise.resolve([{ slug: "nephrotic-syndrome" }]);
      if (query.includes("UPDATE public.topic_pages SET status = 'generating'")) return Promise.resolve([{ slug: "nephrotic-syndrome" }]);
      if (query.includes("UPDATE public.topic_pages")) return Promise.resolve([]);
      return Promise.resolve([]);
    });
  });

  it("generates and publishes a reviewed public topic without a bearer token", async () => {
    const res = responseRecorder();
    await handler({
      method: "POST",
      headers: { "cf-connecting-ip": "198.51.100.10" },
      body: { name: "Nephrotic syndrome", category: "Medicine", context: "Clinical overview" },
    } as any, res as any);

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ status: "published", saved: true, slug: "nephrotic-syndrome" });
    // the sign-in-only database function refuses visitors, so it must not be asked
    expect(mocks.sql.mock.calls.some(([q]) => q.join(" ").includes("publish_topic_page"))).toBe(false);
    const gatewayCall = mocks.fetch.mock.calls.find(([url]) => String(url).includes("supabase.co/functions/v1/ompath-ai"));
    expect(gatewayCall).toBeDefined();
    expect(JSON.parse(gatewayCall[1].body)).toMatchObject({ task: "public_topic", name: "Nephrotic syndrome" });
    expect(gatewayCall[1].headers["x-ompath-guest-ip"]).toBe("198.51.100.10");
  });

  it("shows an older, shorter page as it is: opening it never takes it offline and never spends AI", async () => {
    const legacyPage = {
      ...page,
      sections: [
        "Definition and diagnosis", "Severity and staging", "Causes, most likely first",
        "How it presents", "Investigations", "Red flags and complications", "Management",
        "Follow-up and prevention", "Often confused with", "Where results can mislead",
      ].map((h) => ({ h, p: "A substantive clinical explanation of this section and its relevance to diagnosis and management." })),
      exam: ["Question one", "Question two", "Question three"],
      mcqs: [], saqs: [], essays: [],
    };
    mocks.sql.mockImplementation((strings: TemplateStringsArray) => {
      const query = strings.join(" ");
      if (query.includes("SELECT status, content")) return Promise.resolve([{
        status: "published", content: legacyPage, updated_at: new Date().toISOString(), name: "Nephrotic syndrome",
      }]);
      if (query.includes("SET content =")) return Promise.resolve([{ slug: "nephrotic-syndrome" }]);
      if (query.includes("UPDATE public.topic_pages SET status = 'generating'")) return Promise.resolve([{ slug: "nephrotic-syndrome" }]);
      if (query.includes("SELECT public.publish_topic_page")) return Promise.resolve([{ result: { ok: true, existing: false } }]);
      return Promise.resolve([]);
    });
    const res = responseRecorder();
    await handler({
      method: "POST",
      headers: { "cf-connecting-ip": "198.51.100.13" },
      body: { name: "Nephrotic syndrome" },
    } as any, res as any);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ status: "published", saved: true, existing: true });
    expect(mocks.fetch.mock.calls.filter(([url]) => String(url).includes("supabase.co/functions/v1/ompath-ai"))).toHaveLength(0);
    expect(mocks.sql.mock.calls.some(([q]) => q.join(" ").includes("'generating'"))).toBe(false);
  });

  it("keeps deep-note generation protected for guests", async () => {
    const res = responseRecorder();
    await handler({
      method: "POST",
      headers: { "cf-connecting-ip": "198.51.100.11" },
      body: { name: "Nephrotic syndrome", mode: "deep" },
    } as any, res as any);

    expect(res.statusCode).toBe(401);
    expect(res.body).toMatchObject({ status: "rejected", reason: "login_required" });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("returns an existing published topic without spending another generation", async () => {
    mocks.sql.mockImplementation((strings: TemplateStringsArray) => {
      const query = strings.join(" ");
      if (query.includes("SELECT status, content")) return Promise.resolve([{
        status: "published", content: page, updated_at: new Date().toISOString(), name: "Nephrotic syndrome",
      }]);
      return Promise.resolve([]);
    });
    for (let i = 0; i < 7; i++) {
      const res = responseRecorder();
      await handler({
        method: "POST",
        headers: { "cf-connecting-ip": "198.51.100.12" },
        body: { name: "Nephrotic syndrome" },
      } as any, res as any);
      expect(res.statusCode).toBe(200);
      expect(res.body).toMatchObject({ status: "published", existing: true });
    }
    expect(mocks.fetch.mock.calls.filter(([url]) => String(url).includes("supabase.co/functions/v1/ompath-ai"))).toHaveLength(0);
  });
});

describe("automated visitors", () => {
  it("never spend AI quota on a new topic", async () => {
    mocks.fetch.mockClear();
    mocks.sql.mockReset();
    mocks.sql.mockResolvedValue([]);
    const res = responseRecorder();
    await handler({ method: "POST", headers: { "user-agent": "Googlebot/2.1" }, body: { name: "Crawled topic" } } as any, res as any);
    expect(res.statusCode).toBe(404);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
