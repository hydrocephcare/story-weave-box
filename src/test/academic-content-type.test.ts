import { describe, expect, it } from "vitest";
import { classifyContentType, type UnitResource } from "@/lib/academic";

const resource = (overrides: Partial<UnitResource>): UnitResource => ({
  id: "assessment-1", title: "General Surgery questions", slug: "general-surgery-questions",
  category: "Year 4: General Surgery", content_type: null, created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-02T00:00:00Z", kind: "essay", ...overrides,
} as UnitResource);

describe("unit assessment content types", () => {
  it("separates short-answer and long-answer practice", () => {
    expect(classifyContentType(resource({ kind: "essay", short_answer_questions: [{ q: "Q", a: "A" }], content_type: "SAQ Practice" }))).toBe("SAQ Practice");
    expect(classifyContentType(resource({ kind: "essay", long_answer_questions: [{ q: "Q", a: "A" }], content_type: "LAQ Practice" }))).toBe("LAQ Practice");
  });

  it("recognises MCQ papers and end-semester exams", () => {
    expect(classifyContentType(resource({ kind: "mcq", title: "Year 4 MCQ paper", exam_type: "MCQ Paper" }))).toBe("MCQ Paper");
    expect(classifyContentType(resource({ kind: "paper", title: "End of Semester 1 examination", exam_type: "End of Semester 1" }))).toBe("End-semester Exam");
  });

  it("does not turn an MCQ bank into a timed examination", () => {
    expect(classifyContentType(resource({ kind: "mcq", title: "Surgery MCQ bank", exam_type: "Question bank" }))).toBe("MCQ Bank");
  });
});
