import { describe, expect, it } from "vitest";
import { classifyAssessmentKind } from "@/lib/assessment-kind";

describe("assessment library type classification", () => {
  it("keeps CATs and end-semester examinations distinct", () => {
    expect(classifyAssessmentKind("Surgery CAT 1", "", "", "", "article")).toBe("CAT");
    expect(classifyAssessmentKind("Year 4 End of Semester 1 Examination", "", "", "", "full-paper")).toBe("End-semester exam");
  });

  it("distinguishes past papers, MCQ papers and MCQ banks", () => {
    expect(classifyAssessmentKind("2025 Main Examination", "", "", "", "full-paper")).toBe("Past paper");
    expect(classifyAssessmentKind("Year 4 MCQ Paper", "Past Paper", "", "", "mcq")).toBe("MCQ paper");
    expect(classifyAssessmentKind("Cardiology question bank", "", "", "", "mcq")).toBe("MCQ bank");
  });

  it("recognises SAQ and LAQ practice separately", () => {
    expect(classifyAssessmentKind("SAQ Practice: General Surgery", "", "", "", "essay")).toBe("SAQ");
    expect(classifyAssessmentKind("LAQ Practice: General Surgery", "", "", "", "essay")).toBe("LAQ");
  });

  it("keeps explicit timed assessments distinct from ordinary past papers", () => {
    expect(classifyAssessmentKind("Weekly timed exam", "", "", "", "article")).toBe("Timed exam");
    expect(classifyAssessmentKind("Surgery revision", "", "", "", "essay")).toBe("Written practice");
  });
});
