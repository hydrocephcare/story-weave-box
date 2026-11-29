import { describe, expect, it, vi } from "vitest";
import { askReviewedModel } from "../../supabase/functions/_shared/topicAi.js";

describe("single-charge reviewed AI gateway", () => {
  it("sends one authenticated request and returns both draft and Gemini review", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        draft: { text: '{"cards":[]}', model: "groq-test" },
        review: { text: '{"status":"passed","cards":[]}', model: "gemini-test" },
      }),
    }));
    const result = await askReviewedModel("draft prompt", {
      env: {
        OMPATH_SUPABASE_AI_URL: "https://gateway.example.invalid",
        OMPATH_SUPABASE_AI_TOKEN: "Bearer test-token",
        OMPATH_AI_FEATURE: "ai_flashcard_generation",
      },
      fetchImpl,
      reviewPromptPrefix: "Review the following draft against the source page: ",
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [, request] = fetchImpl.mock.calls[0];
    const body = JSON.parse(request.body);
    expect(new Headers(request.headers).get("x-neon-authorization")).toBe("test-token");
    expect(new Headers(request.headers).get("authorization")).toBe("Bearer test-token");
    expect(body.task).toBe("reviewed_provider_call");
    expect(body.feature).toBe("ai_flashcard_generation");
    expect(body.prompt).toBe("draft prompt");
    expect(body.reviewPromptPrefix).toContain("Review the following draft");
    expect(result.draft.model).toBe("groq-test");
    expect(result.review.model).toBe("gemini-test");
  });

  it("refuses direct provider fallback when gateway authentication is absent", async () => {
    const fetchImpl = vi.fn();
    await expect(askReviewedModel("draft prompt", {
      env: { OMPATH_SUPABASE_AI_URL: "https://gateway.example.invalid" },
      fetchImpl,
      reviewPromptPrefix: "Review this draft: ",
    })).rejects.toThrow("authenticated central gateway");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
