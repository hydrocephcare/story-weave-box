import { describe, expect, it } from "vitest";
import { answerStyle, isConfusionFollowUp } from "@/lib/ompathAiStyle";

describe("Ompath AI teaching style", () => {
  it("recognises common statements that the student is confused", () => {
    expect(isConfusionFollowUp("I don't understand")).toBe(true);
    expect(isConfusionFollowUp("not understanding")).toBe(true);
    expect(isConfusionFollowUp("not undertanding")).toBe(true);
    expect(isConfusionFollowUp("I am still confused")).toBe(true);
    expect(isConfusionFollowUp("Explain it again")).toBe(true);
  });
  it("does not classify a new medical question as confusion", () => {
    expect(isConfusionFollowUp("Explain hereditary haemochromatosis")).toBe(false);
  });
  it("asks for a different, simpler teaching strategy after confusion", () => {
    const prompt = answerStyle("I don't understand", 4);
    expect(prompt).toContain("Do not repeat or lightly reword");
    expect(prompt).toContain("everyday language");
    expect(prompt).toContain("one simple concrete analogy");
  });
  it("asks exam explanations to begin with definitions and normal physiology", () => {
    const prompt = answerStyle("Explain this exam question simply; correct answer: C", 4);
    expect(prompt).toContain("normal physiology first");
    expect(prompt).toContain("why the alternatives are wrong");
  });
});
