import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module
import { cleanMcqs, isFaulty } from "../../api/_lib/paperQuality.js";
// @ts-expect-error plain JS module
import { figurePages } from "../lib/figure-pages";

const q = (extra = {}) => ({ n: 1, q: "Which drug is first line for status epilepticus?", options: ["Diazepam", "Phenytoin", "Aspirin", "Insulin"], correct: 0, ...extra });

describe("paper quality", () => {
  it("drops duplicate, short and out-of-range questions", () => {
    expect(isFaulty(q({ options: ["A", "A", "B", "C"] }))).toBe(true);
    expect(isFaulty(q({ options: ["A", "B", "C"] }))).toBe(true);
    expect(isFaulty(q({ correct: 9 }))).toBe(true);
    expect(isFaulty(q())).toBe(false);
  });
  it("keeps the right answer right after shuffling, and spreads positions", () => {
    const spots = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const [out] = cleanMcqs([q({ q: `Question number ${i} about something clinical` })]);
      expect(out.options[out.correct]).toBe("Diazepam");
      spots.add(out.correct);
    }
    expect(spots.size).toBeGreaterThan(2);
  });
  it("does not shuffle options that point at each other", () => {
    const fixed = q({ options: ["Diazepam", "Phenytoin", "Aspirin", "All of the above"], correct: 3 });
    expect(cleanMcqs([fixed])[0].options).toEqual(fixed.options);
  });
  it("keeps only pages near figure questions", () => {
    const text = Array.from({ length: 40 }, (_, i) => `\n${i + 1}. ${i === 30 ? "The ECG shown below" : "Plain question"} text`).join("");
    const pages = figurePages(text, 10);
    expect(pages.length).toBeLessThanOrEqual(6);
    expect(pages.length).toBeGreaterThan(0);
    expect(figurePages("no figures here at all", 10)).toEqual([]);
  });
});

describe("course outlines are refused", () => {
  it("rejects a curriculum document but accepts an exam paper", async () => {
    // @ts-expect-error plain JS module
    const { assessContribution } = await import("../../api/_lib/paperIngest.js");
    const filler = " Students will attend lectures and clinical rotations each week.".repeat(12);
    const outline = `Department of Paediatrics Course Outline. Learning outcomes: 1. describe growth. 2. take a history. 3. examine a child. 4. manage fever. Course coordinator and mode of delivery below.${filler}`;
    expect(assessContribution({ text: outline, fileName: "outline.pdf" }).ok).toBe(false);
    const paper = "Time allowed: 2 hours. Answer all questions.\n" + Array.from({ length: 8 }, (_, i) => `${i + 1}. Which of the following is true about measles?\nA. a\nB. b\nC. c\nD. d\n`).join("") + filler;
    expect(assessContribution({ text: paper, fileName: "paeds.pdf" }).ok).toBe(true);
  });
});
