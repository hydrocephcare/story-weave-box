import { describe, expect, it } from "vitest";
import { classifyContentType, yearFromLegacyCategory } from "@/lib/academic";

describe("academic resource classification", () => {
  it("keeps weekly and spot MCQ sets in the MCQ library category", () => {
    expect(classifyContentType({ kind: "mcq", title: "Weekly Year 1 Aponeurosis Anatomy Exam", exam_type: "Weekly Exam" } as any)).toBe("MCQ Bank");
    expect(classifyContentType({ kind: "mcq", title: "Year 1 Histology Image Spot Exam", exam_type: "Spot Exam" } as any)).toBe("MCQ Bank");
  });

  it("preserves CAT and past-paper classification for MCQ sets", () => {
    expect(classifyContentType({ kind: "mcq", title: "Surgery CAT 1", exam_type: "CAT" } as any)).toBe("CAT");
    expect(classifyContentType({ kind: "mcq", title: "Year 4 Internal Medicine Past Paper MCQs", exam_type: "Past Paper" } as any)).toBe("Past Paper");
  });

  it("allows full-paper records to be classified as timed exams", () => {
    expect(classifyContentType({ kind: "paper", title: "Weekly Surgery Exam", exam_type: "Weekly Exam" } as any)).toBe("Timed Exam");
  });
  it("parses the academic year from legacy year-prefixed categories", () => {
    expect(yearFromLegacyCategory("Year 4: Surgery")).toBe(4);
    expect(yearFromLegacyCategory("Year 1: Anatomy")).toBe(1);
    expect(yearFromLegacyCategory("Year 3: General Pathology")).toBe(3);
    expect(yearFromLegacyCategory("Surgery")).toBeNull();
  });

});
