import { describe, expect, it } from "vitest";
import { isExamLike } from "@/lib/mcqSet";
import { classifyContentType, resourcePath, type UnitResource } from "@/lib/academic";

describe("MCQ route mode", () => {
  it("never redirects a question bank to timed exams based on its title or category", () => {
    expect(isExamLike({ title: "Weekly Year 1 Aponeurosis Anatomy Exam", category: "Weekly Exam: Year 1: Aponeurosis - Anatomy", exam_year: "1", source_type: null })).toBe(false);
    expect(isExamLike({ title: "Year 1 Histology Image Spot Exam", category: "Spot Exam: Year 1: Histology", exam_year: "1", source_type: "ai_generated_spot" })).toBe(false);
    expect(isExamLike({ title: "Surgery CAT 1", category: "Year 4: Surgery", exam_year: "2025", source_type: "mcq_bank" })).toBe(false);
  });
  it("keeps an explicitly timed MCQ set in self-paced practice on unit pages", () => {
    const resource = {
      id: "surgery-weekly-1",
      title: "Weekly Year 4 Surgery MCQs",
      slug: "weekly-year-4-surgery-mcqs",
      category: "Weekly Exam: Year 4: Surgery",
      unit_id: "y4-surgery",
      publication_destinations: ["mcq_library", "exam_center"],
      content_type: null,
      created_at: "2026-12-04T00:00:00Z",
      updated_at: null,
      kind: "mcq",
    } as UnitResource;
    expect(resourcePath(resource)).toBe("/mcqs/weekly-year-4-surgery-mcqs");
    expect(classifyContentType(resource)).toBe("MCQ Bank");
  });

});
