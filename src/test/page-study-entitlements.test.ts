import { beforeEach, describe, expect, it, vi } from "vitest";

const { consumeEntitlement, askModel } = vi.hoisted(() => ({
  consumeEntitlement: vi.fn(),
  askModel: vi.fn(),
}));

vi.mock("../../api/_lib/entitlements.js", () => ({ consumeEntitlement }));
vi.mock("../../api/_lib/supabaseAiEnv.js", () => ({
  supabaseAiEnv: () => ({ GROQ_API_KEY: "test-key", OMPATH_SUPABASE_AI_TOKEN: "test-token" }),
}));
vi.mock("../../supabase/functions/_shared/topicAi.js", () => ({ askModel }));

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
});

describe("page-study Premium entitlement enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ["cards", "ai_flashcard_generation"],
    ["quiz", "ai_mcq_generation"],
    ["essays", "ai_note_generation"],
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
