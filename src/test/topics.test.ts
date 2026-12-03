import { afterEach, describe, expect, it, vi } from "vitest";
import { imageCaption, resolveTopicSlug, topicPath } from "@/lib/topics";

describe("topic pages", () => {
  afterEach(() => vi.restoreAllMocks());

  it("builds the page address", () => {
    expect(topicPath("humerus")).toBe("/topic/humerus");
  });

  it("tidies question-bank image captions", () => {
    expect(imageCaption("Q15 - humerus specimen with A and B labelled")).toBe("Humerus specimen with A and B labelled");
    expect(imageCaption("Q3: back dissection")).toBe("Back dissection");
    expect(imageCaption("")).toBe("Image");
  });

  it("finds the page for an abbreviation, whatever its case", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => ({
      ok: true,
      json: async () => String(url).includes("aliases")
        ? { odd: "oppositional-defiant-disorder", humerus: "humerus", sle: "systemic-lupus-erythematosus-sle", "systemic-lupus-erythematosus-sle": "systemic-lupus-erythematosus-sle" }
        : [
            { s: "systemic-lupus-erythematosus", n: "Systemic Lupus Erythematosus", a: ["SLE"], ai: 1, d: 12 },
            { s: "systemic-lupus-erythematosus-sle", n: "Systemic Lupus Erythematosus SLE", a: [], ai: 1, d: 0 },
            { s: "humerus", n: "Humerus", a: [], ai: 1, d: 8 },
            { s: "structural-causes", n: "Structural Causes", a: ["PALM"], ai: 0, d: 20 },
            { s: "aponeurosis", n: "Aponeurosis", a: [], ai: 0, d: 28 },
          ],
    })));
    await expect(resolveTopicSlug("ODD")).resolves.toBe("oppositional-defiant-disorder");
    await expect(resolveTopicSlug("humerus")).resolves.toBe("humerus");
    await expect(resolveTopicSlug("SLE")).resolves.toBe("systemic-lupus-erythematosus");
    await expect(resolveTopicSlug("systemic-lupus-erythematosus-sle")).resolves.toBe("systemic-lupus-erythematosus");
    await expect(resolveTopicSlug("not-a-topic")).resolves.toBeNull();
    await expect(resolveTopicSlug("Palma aponeurosis")).resolves.toBeNull();
    await expect(resolveTopicSlug("PALM aponeurosis")).resolves.toBeNull();
    vi.unstubAllGlobals();
  });
});
