import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("topic-page resilience and review presentation", () => {
  it("bounds topic generation and status polling requests", () => {
    const writer = fs.readFileSync("src/lib/topicWriter.ts", "utf8");
    expect(writer).toContain("signal: signal ?? AbortSignal.timeout(160000)");
    expect(writer).toContain("signal: AbortSignal.timeout(5000)");
  });

  it("offers a quick answer during both loading and generation states", () => {
    const page = fs.readFileSync("src/pages/TopicPage.tsx", "utf8");
    expect(page).toContain('if (phase === "loading") return (');
    expect(page).toContain("Opening the notes and questions.");
    expect(page).toContain("Quick Answer");
    expect(page).toContain("Start with the short answer and the notes below.");
  });

  it("does not expose the AI provider or clinician-review disclaimer in the topic badge", () => {
    const page = fs.readFileSync("src/pages/TopicPage.tsx", "utf8");
    expect(page).not.toContain("AI cross-checked by Gemini");
    // students see the page, not how it is made
    expect(page).not.toContain("being prepared");
    expect(page).not.toContain("Groq drafts the material");
    expect(page).not.toContain("Gemini independently checks");
    expect(page).not.toContain("not reviewed by a doctor");
  });
});
