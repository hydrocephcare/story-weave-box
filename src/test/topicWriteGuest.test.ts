import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  generateReviewedTopicPage: vi.fn(),
  sql: vi.fn(),
  neon: vi.fn(),
}));

vi.mock("@neondatabase/serverless", () => ({
  neon: mocks.neon,
}));
vi.mock("../../supabase/functions/_shared/topicAi.js", () => ({
  generateReviewedTopicPage: mocks.generateReviewedTopicPage,
}));

vi.stubEnv("DATABASE_URL", "postgres://guest-topic-test");
const { default: handler } = await import("../../api/_lib/topicWrite.js");

const page = {
  medical: true,
  title: "Nephrotic syndrome",
  summary: "Nephrotic syndrome is a clinical condition characterised by heavy proteinuria and its systemic consequences. This summary is sufficiently detailed for validation.",
  sections: Array.from({ length: 10 }, (_, i) => ({ h: "Clinical section " + (i + 1), p: "A substantive explanation of the clinical topic, its mechanisms, diagnosis, management and implications for patient care." })),
  exam: Array.from({ length: 8 }, (_, i) => "Clinical question " + (i + 1)),
  mcqs: Array.from({ length: 8 }, (_, i) => ({ q: "Clinical question " + (i + 1), o: ["A", "B", "C", "D", "E"], a: i % 5, e: "This is the correct answer because it follows the established clinical evidence and mechanism." })),
  saqs: Array.from({ length: 3 }, (_, i) => ({ q: "Short-answer question " + (i + 1), marks: 5, answer: "A structured model answer explaining the key clinical principles, diagnostic approach and management." })),
  essays: [{ q: "Discuss nephrotic syndrome.", marks: 20, answer: "A comprehensive model essay covering definition, causes, pathophysiology, clinical features, investigations, management, complications and follow-up." }],
  aiReview: { status: "passed", model: "gemini-review" },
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
    mocks.generateReviewedTopicPage.mockResolvedValue({ page });
    mocks.sql.mockImplementation((strings: TemplateStringsArray) => {
      const query = strings.join(" ");
      if (query.includes("SELECT status, content")) return Promise.resolve([]);
      if (query.includes("SELECT count(*)")) return Promise.resolve([{ total: 0 }]);
      if (query.includes("INSERT INTO public.topic_pages")) return Promise.resolve([{ slug: "nephrotic-syndrome" }]);
      if (query.includes("SELECT public.publish_topic_page")) return Promise.resolve([{ result: { ok: true, existing: false } }]);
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
    expect(mocks.generateReviewedTopicPage).toHaveBeenCalledOnce();
    const options = mocks.generateReviewedTopicPage.mock.calls[0][1];
    expect(options.env.OMPATH_SUPABASE_AI_URL).toBeUndefined();
    expect(options.env.OMPATH_SUPABASE_AI_TOKEN).toBeUndefined();
  });

  it("recognises a complete legacy clinical layout while new pages require full practice banks", async () => {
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
      return Promise.resolve([]);
    });
    const res = responseRecorder();
    await handler({
      method: "POST",
      headers: { "cf-connecting-ip": "198.51.100.13" },
      body: { name: "Nephrotic syndrome" },
    } as any, res as any);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ status: "published", existing: true });
    expect(mocks.generateReviewedTopicPage).not.toHaveBeenCalled();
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
    expect(mocks.generateReviewedTopicPage).not.toHaveBeenCalled();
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
    expect(mocks.generateReviewedTopicPage).not.toHaveBeenCalled();
  });
});
