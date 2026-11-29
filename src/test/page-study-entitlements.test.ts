import { beforeEach, describe, expect, it, vi } from "vitest";

const { askModel, askReviewedModel, findExistingGeneratedDeck, publishGeneratedFlashcardDeck } = vi.hoisted(() => ({
  askModel: vi.fn(),
  askReviewedModel: vi.fn(),
  findExistingGeneratedDeck: vi.fn(),
  publishGeneratedFlashcardDeck: vi.fn(),
}));

vi.mock("../../api/_lib/supabaseAiEnv.js", () => ({
  supabaseAiEnv: (req: any, { feature }: { feature: string }) => ({
    OMPATH_SUPABASE_AI_TOKEN: req?.headers?.authorization ? "test-token" : "",
    OMPATH_AI_FEATURE: feature,
  }),
}));
vi.mock("../../supabase/functions/_shared/topicAi.js", () => ({ askModel, askReviewedModel }));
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

const cards = [
  { q: "What is acute kidney injury?", a: "An abrupt decline in kidney function." },
  { q: "What is a pre-renal cause of AKI?", a: "Reduced renal perfusion, such as hypovolaemia." },
  { q: "What is post-renal AKI?", a: "Impaired urine drainage due to urinary tract obstruction." },
];

describe("page-study central AI gateway and entitlement boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findExistingGeneratedDeck.mockResolvedValue(null);
    askModel.mockResolvedValue({ text: JSON.stringify({ suggestions: ["hepatitis"] }) });
    askReviewedModel.mockResolvedValue({
      draft: { text: JSON.stringify({ cards }) , model: "groq-draft" },
      review: { text: JSON.stringify({ status: "passed", cards, issues: [] }), model: "gemini-review" },
    });
    publishGeneratedFlashcardDeck.mockResolvedValue({
      id: "deck-2", slug: "acute-kidney-injury-flashcards",
      title: "Acute kidney injury: Flashcards", card_count: 3,
      cards: cards.map((card) => ({ question: card.q, answer: card.a })),
    });
  });

  it("routes flashcard draft and Gemini review through one metered gateway call", async () => {
    const res = response();
    await handler({
      method: "POST",
      headers: { authorization: "Bearer valid-neon-token" },
      body: bodyFor("cards"),
    } as any, res as any);

    expect(askReviewedModel).toHaveBeenCalledTimes(1);
    expect(askReviewedModel.mock.calls[0][1].env).toMatchObject({
      OMPATH_SUPABASE_AI_TOKEN: "test-token",
      OMPATH_AI_FEATURE: "ai_flashcard_generation",
    });
    expect(askReviewedModel.mock.calls[0][1].reviewPromptPrefix).toContain("independent medical-education quality reviewer");
    expect(askModel).not.toHaveBeenCalled();
    expect(publishGeneratedFlashcardDeck).toHaveBeenCalledWith(expect.objectContaining({
      sourceReference: "/topic/acute-kidney-injury",
      sourcePath: "/topic/acute-kidney-injury",
      reviewerModel: "gemini-review",
    }));
    expect(res.result.statusCode).toBe(200);
    expect((res.result.body as any).deck.slug).toBe("acute-kidney-injury-flashcards");
  });

  it("reuses a previously reviewed shared deck without another AI gateway call", async () => {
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
    expect(askReviewedModel).not.toHaveBeenCalled();
    expect(askModel).not.toHaveBeenCalled();
  });

  it("does not publish flashcards when Gemini rejects the draft", async () => {
    askReviewedModel.mockResolvedValue({
      draft: { text: JSON.stringify({ cards }), model: "groq-draft" },
      review: { text: JSON.stringify({ status: "rejected", cards: cards.slice(0, 2), issues: ["Insufficient coverage"] }), model: "gemini-review" },
    });
    const res = response();
    await handler({
      method: "POST",
      headers: { authorization: "Bearer valid-neon-token" },
      body: bodyFor("cards"),
    } as any, res as any);

    expect(res.result.statusCode).toBe(422);
    expect(publishGeneratedFlashcardDeck).not.toHaveBeenCalled();
  });

  it.each([
    ["quiz", "ai_mcq_generation"],
    ["essays", "ai_essay_generation"],
  ] as const)("passes the %s allowance to the central gateway without a local second charge", async (mode, feature) => {
    askModel.mockResolvedValue({ text: JSON.stringify(mode === "quiz"
      ? { questions: [
          { q: "Which finding suggests AKI?", options: ["A", "B", "C", "D"], answer: 0, why: "Test" },
          { q: "Which cause is pre-renal?", options: ["A", "B", "C", "D"], answer: 1, why: "Test" },
          { q: "Which cause is post-renal?", options: ["A", "B", "C", "D"], answer: 2, why: "Test" },
        ] }
      : { essays: [
          { q: "Explain AKI.", marks: 10, points: ["One", "Two"], answer: "A sufficiently detailed model answer explaining acute kidney injury and its clinical reasoning." },
          { q: "Discuss pre-renal AKI.", marks: 10, points: ["One", "Two"], answer: "A sufficiently detailed model answer explaining pre-renal acute kidney injury and its clinical reasoning." },
          { q: "Outline post-renal AKI.", marks: 10, points: ["One", "Two"], answer: "A sufficiently detailed model answer explaining post-renal acute kidney injury and its clinical reasoning." },
        ] }) });
    const res = response();
    await handler({
      method: "POST",
      headers: { authorization: "Bearer valid-neon-token" },
      body: bodyFor(mode),
    } as any, res as any);

    expect(askModel).toHaveBeenCalledTimes(1);
    expect(askModel.mock.calls[0][1].env.OMPATH_AI_FEATURE).toBe(feature);
    expect(askReviewedModel).not.toHaveBeenCalled();
  });

  it("requires a session before spelling assistance can call the AI gateway", async () => {
    const res = response();
    await handler({ method: "POST", headers: {}, body: bodyFor("spell") } as any, res as any);
    expect(res.result.statusCode).toBe(401);
    expect(askModel).not.toHaveBeenCalled();
  });

  it("routes authenticated spelling assistance through the free search-prediction feature", async () => {
    const res = response();
    await handler({
      method: "POST",
      headers: { authorization: "Bearer valid-neon-token" },
      body: bodyFor("spell"),
    } as any, res as any);

    expect(askModel).toHaveBeenCalledTimes(1);
    expect(askModel.mock.calls[0][1].env.OMPATH_AI_FEATURE).toBe("search_prediction");
    expect(res.result.statusCode).toBe(200);
    expect((res.result.body as any).suggestions).toEqual(["hepatitis"]);
  });
});
