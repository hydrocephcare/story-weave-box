import { beforeEach, describe, expect, it, vi } from "vitest";

const { consumeEntitlement, askModel, askGeminiModel, findExistingGeneratedDeck, publishGeneratedFlashcardDeck } = vi.hoisted(() => ({
  consumeEntitlement: vi.fn(),
  askModel: vi.fn(),
  askGeminiModel: vi.fn(),
  findExistingGeneratedDeck: vi.fn(),
  publishGeneratedFlashcardDeck: vi.fn(),
}));

vi.mock("../../api/_lib/entitlements.js", () => ({ consumeEntitlement }));
vi.mock("../../api/_lib/supabaseAiEnv.js", () => ({
  supabaseAiEnv: () => ({ GROQ_API_KEY: "test-key", OMPATH_SUPABASE_AI_TOKEN: "test-token" }),
}));
vi.mock("../../supabase/functions/_shared/topicAi.js", () => ({ askModel, askGeminiModel }));
vi.mock("../../api/_lib/generatedFlashcards.js", () => ({ findExistingGeneratedDeck, publishGeneratedFlashcardDeck }));

import handler from "../../api/_lib/pageStudy.js";

function response() {
  const result: { statusCode: number; body: unknown; headers: Record<string, string> } = {
    statusCode: 200,
    body: null,
    headers: {},
  };
  return {
    result,
    setHeader(name: string, value: string) { result.headers[name] = value; return this; },
    status(code: number) { result.statusCode = code; return this; },
    json(body: unknown) { result.body = body; return this; },
  };
}

const bodyFor = (mode: "cards" | "quiz" | "essays" | "spell") => ({
  mode,
  title: "Acute kidney injury",
  query: "hepatits",
  text: "Acute kidney injury is an abrupt decline in kidney function. ".repeat(8),
  source_path: "/topic/acute-kidney-injury",
  source_reference: "/topic/acute-kidney-injury",
});

describe("page-study Premium entitlement enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findExistingGeneratedDeck.mockResolvedValue(null);
  });

  it.each([
    ["cards", "ai_flashcard_generation"],
    ["quiz", "ai_mcq_generation"],
    ["essays", "ai_essay_generation"],
  ] as const)("blocks %s generation when its central allowance is exhausted", async (mode, feature) => {
    consumeEntitlement.mockResolvedValue({
      allowed: false,
      status: 402,
      reason: "quota_exhausted",
      remaining: 0,
      limit: 2,
      period: "week",
    });
    const res = response();

    await handler({
      method: "POST",
      headers: { authorization: "Bearer valid-neon-token" },
      body: bodyFor(mode),
    } as any, res as any);

    expect(consumeEntitlement).toHaveBeenCalledWith(expect.objectContaining({
      headers: { authorization: "Bearer valid-neon-token" },
    }), feature);
    expect(res.result.statusCode).toBe(402);
    expect((res.result.body as any).upgrade_required).toBe(true);
    expect(askModel).not.toHaveBeenCalled();
  });



  it("reuses a previously reviewed shared deck without charging another generation", async () => {
    findExistingGeneratedDeck.mockResolvedValue({
      id: "deck-1",
      slug: "acute-kidney-injury-flashcards",
      title: "Acute kidney injury: Flashcards",
      cards: [{ question: "What is AKI?", answer: "An abrupt decline in kidney function." }],
    });
    const res = response();

    await handler({
      method: "POST",
      headers: { authorization: "Bearer valid-neon-token" },
      body: bodyFor("cards"),
    } as any, res as any);

    expect(res.result.statusCode).toBe(200);
    expect((res.result.body as any).deck.slug).toBe("acute-kidney-injury-flashcards");
    expect(consumeEntitlement).not.toHaveBeenCalled();
    expect(askModel).not.toHaveBeenCalled();
  });

  it("publishes only independently checked flashcards to the shared library", async () => {
    consumeEntitlement.mockResolvedValue({ allowed: true, status: 200 });
    const cards = [
      { q: "What is acute kidney injury?", a: "An abrupt decline in kidney function." },
      { q: "What is a pre-renal cause of AKI?", a: "Reduced renal perfusion, such as hypovolaemia." },
      { q: "What is post-renal AKI?", a: "Impaired urine drainage due to urinary tract obstruction." },
    ];
    askModel.mockResolvedValue({ text: JSON.stringify({ cards }) });
    askGeminiModel.mockResolvedValue({ text: JSON.stringify({ status: "passed", cards }), model: "gemini-review" });
    publishGeneratedFlashcardDeck.mockResolvedValue({
      id: "deck-2", slug: "acute-kidney-injury-flashcards", title: "Acute kidney injury: Flashcards", card_count: 3, cards: [],
    });
    const res = response();

    await handler({
      method: "POST",
      headers: { authorization: "Bearer valid-neon-token" },
      body: bodyFor("cards"),
    } as any, res as any);

    expect(consumeEntitlement).toHaveBeenCalledWith(expect.any(Object), "ai_flashcard_generation");
    expect(askGeminiModel).toHaveBeenCalledTimes(1);
    expect(publishGeneratedFlashcardDeck).toHaveBeenCalledWith(expect.objectContaining({
      sourceReference: "/topic/acute-kidney-injury",
      sourcePath: "/topic/acute-kidney-injury",
      reviewerModel: "gemini-review",
    }));
    expect(res.result.statusCode).toBe(200);
    expect((res.result.body as any).deck.slug).toBe("acute-kidney-injury-flashcards");
  });

  it("does not publish flashcards when the independent review rejects the draft", async () => {
    consumeEntitlement.mockResolvedValue({ allowed: true, status: 200 });
    const cards = [
      { q: "What is acute kidney injury?", a: "An abrupt decline in kidney function." },
      { q: "What is a pre-renal cause of AKI?", a: "Reduced renal perfusion." },
      { q: "What is post-renal AKI?", a: "Impaired urine drainage." },
    ];
    askModel.mockResolvedValue({ text: JSON.stringify({ cards }) });
    askGeminiModel.mockResolvedValue({ text: JSON.stringify({ status: "rejected", cards: cards.slice(0, 2), issues: ["Insufficient coverage"] }), model: "gemini-review" });
    const res = response();

    await handler({
      method: "POST",
      headers: { authorization: "Bearer valid-neon-token" },
      body: bodyFor("cards"),
    } as any, res as any);

    expect(res.result.statusCode).toBe(422);
    expect(publishGeneratedFlashcardDeck).not.toHaveBeenCalled();
  });

  it("does not charge the study-material allowance for spelling suggestions", async () => {
    askModel.mockResolvedValue({ text: JSON.stringify({ suggestions: ["hepatitis"] }) });
    const res = response();

    await handler({
      method: "POST",
      headers: {},
      body: bodyFor("spell"),
    } as any, res as any);

    expect(consumeEntitlement).not.toHaveBeenCalled();
    expect(res.result.statusCode).toBe(200);
    expect((res.result.body as any).suggestions).toEqual(["hepatitis"]);
  });
});
