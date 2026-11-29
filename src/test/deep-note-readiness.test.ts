import { describe, expect, it } from "vitest";
import { deepNoteReady } from "../../api/_lib/deepNoteReadiness.js";

const now = new Date("2026-11-29T12:00:00.000Z");
const validDeep = {
  checked: "2026-11-29",
  reviewStatus: "passed",
  reviewModel: "gemini-clinical-review",
  reviewedAt: "2026-11-29",
  sections: Array.from({ length: 7 }, (_, i) => ({ h: "Section " + i })),
  vivas: Array.from({ length: 12 }, (_, i) => ({ q: "Question " + i, a: "Answer" })),
  mcqs: Array.from({ length: 6 }, (_, i) => ({ q: "MCQ " + i, o: ["A", "B", "C", "D"], a: 0, e: "Explanation" })),
  cases: [{ v: "Case 1", qs: [] }, { v: "Case 2", qs: [] }],
  facts: Array.from({ length: 6 }, (_, i) => "Fact " + i),
  mistakes: Array.from({ length: 5 }, (_, i) => "Mistake " + i),
  exam: Array.from({ length: 12 }, (_, i) => "Exam " + i),
};

describe("deep-note readiness", () => {
  it("accepts structurally complete notes with independent Gemini review evidence", () => {
    expect(deepNoteReady(validDeep, now)).toBe(true);
  });

  it("rejects missing or failed independent review evidence", () => {
    expect(deepNoteReady({ ...validDeep, reviewStatus: "issues" }, now)).toBe(false);
    expect(deepNoteReady({ ...validDeep, reviewModel: "" }, now)).toBe(false);
    expect(deepNoteReady({ ...validDeep, reviewedAt: "" }, now)).toBe(false);
  });

  it("rejects stale check dates and incomplete or oversized structures", () => {
    expect(deepNoteReady({ ...validDeep, checked: "2026-11-28" }, now)).toBe(false);
    expect(deepNoteReady({ ...validDeep, sections: validDeep.sections.slice(0, 6) }, now)).toBe(false);
    expect(deepNoteReady({ ...validDeep, mcqs: Array.from({ length: 11 }, () => ({})) }, now)).toBe(false);
  });

  it("rejects unsafe markup and external links", () => {
    expect(deepNoteReady({ ...validDeep, facts: [...validDeep.facts, "https://example.invalid"] }, now)).toBe(false);
    expect(deepNoteReady({ ...validDeep, facts: [...validDeep.facts, "<script>"] }, now)).toBe(false);
  });
});
