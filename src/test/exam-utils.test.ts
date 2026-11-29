import { describe, expect, it } from "vitest";
import { disciplineForUnit, isoWeekKey, shuffleQuestions } from "../../api/_lib/examUtils.js";

describe("exam generation metadata and rotation", () => {
  it("uses ISO week keys consistently across calendar years", () => {
    expect(isoWeekKey(new Date("2021-01-01T12:00:00Z"))).toBe("2020-W53");
    expect(isoWeekKey(new Date("2026-11-29T12:00:00Z"))).toBe("2026-W48");
  });

  it("classifies Year 1 spot units into the three source disciplines", () => {
    expect(disciplineForUnit("Aponeurosis - Anatomy")).toBe("Gross Anatomy");
    expect(disciplineForUnit("Aponeurosis - Histology")).toBe("Histology");
    expect(disciplineForUnit("Aponeurosis - Embryology")).toBe("Embryology");
  });

  it("shuffles question order deterministically for reproducible mixed papers", () => {
    const questions = ["A", "B", "C", "D", "E"].map((question) => ({ question }));
    const first = shuffleQuestions(questions, "2026-W48:unit-1");
    const second = shuffleQuestions(questions, "2026-W48:unit-1");
    expect(first).toEqual(second);
    expect(first).toHaveLength(5);
    expect(new Set(first.map((item) => item.question))).toEqual(new Set(["A", "B", "C", "D", "E"]));
  });
});
