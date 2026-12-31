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
    expect(page).toContain('if (phase === "loading") return <TopicLoading slug={slug} name={name} />');
    expect(page.match(/<Writing slug=\{slug\} name=\{name\} \/>/g)).toHaveLength(2); // waiting, and waiting on a page that has some material
    expect(page).toContain("<TopicStart slug={slug} name={name} />");
    expect(fs.readFileSync("src/components/topics/TopicStart.tsx", "utf8")).toContain("How is it treated?");
  });

  it("shows the words before the list of all topics has arrived", () => {
    const loader = fs.readFileSync("src/lib/topics.ts", "utf8");
    const shown = loader.indexOf("if (early) { setPage(early)"), waits = loader.indexOf("await resolving");
    expect(shown).toBeGreaterThan(0);
    expect(waits).toBeGreaterThan(shown);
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
