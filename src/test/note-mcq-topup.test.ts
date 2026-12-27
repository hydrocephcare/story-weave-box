import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { askInPieces, fewestMcqs } from "../../api/_lib/topicMaintenance.js";

describe("filling up question sets", () => {
  it("never demands more questions than were asked for", () => {
    for (let asked = 4; asked <= 20; asked++) expect(fewestMcqs(asked), String(asked)).toBeLessThan(asked);
    expect(fewestMcqs(4)).toBe(3);
    expect(fewestMcqs(10)).toBe(8);
    expect(fewestMcqs(20)).toBe(11);
  });
  it("says the AI is busy when nobody answered, and returns nothing when the answers were poor", async () => {
    await expect(askInPieces([3], async () => { throw new Error("AI_BUSY"); }, () => [])).rejects.toThrow("AI_BUSY");
    await expect(askInPieces([3], async () => ({ text: "no" }), () => [])).resolves.toEqual([]);
  });
  it("saves to one set only: every change to the question sets names its row", () => {
    const code = fs.readFileSync("api/_lib/topicMaintenance.js", "utf8");
    const saves = code.match(/UPDATE public\.(?:mcq_sets|flashcard_sets|articles) SET [^"`]*/g) ?? [];
    expect(saves.length).toBeGreaterThan(2);
    for (const save of saves) expect(save).toContain("WHERE");
  });
});
