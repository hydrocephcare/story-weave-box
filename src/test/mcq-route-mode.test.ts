import { describe, expect, it } from "vitest";
import { isExamLike } from "@/lib/mcqSet";

describe("MCQ route mode", () => {
  it("never redirects a question bank to timed exams based on its title or category", () => {
    expect(isExamLike({ title: "Weekly Year 1 Aponeurosis Anatomy Exam", category: "Weekly Exam: Year 1: Aponeurosis - Anatomy", exam_year: "1", source_type: null })).toBe(false);
    expect(isExamLike({ title: "Year 1 Histology Image Spot Exam", category: "Spot Exam: Year 1: Histology", exam_year: "1", source_type: "ai_generated_spot" })).toBe(false);
    expect(isExamLike({ title: "Surgery CAT 1", category: "Year 4: Surgery", exam_year: "2025", source_type: "mcq_bank" })).toBe(false);
  });
});
