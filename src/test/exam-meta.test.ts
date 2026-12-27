import { describe, expect, it } from "vitest";
import { catalogRowMatchesYear, examUnit, examYear, isSpotExam, isTimedExamKind, metaLine, preferredMcqCatalogRow, sameExamUnit, setPath, shortTitle, weeklyDate } from "@/lib/examMeta";

describe("exam titles", () => {
  it("turns a weekly exam title into its unit and date", () => {
    const t = "Weekly Year 3: Medical Virology Exam - October 16, 2026 (Section A: MCQs)";
    expect(shortTitle(t, "Weekly Exam: Year 3: Medical Virology")).toBe("Medical Virology");
    expect(weeklyDate(t)).toBe("16 Oct 2026");
    expect(shortTitle("Weekly Pathology Exam - August 28, 2026 (Section A: MCQs)", "Weekly Exam: Pathology")).toBe("Pathology");
  });
  it("shortens long past-paper titles", () => {
    expect(shortTitle("Medical Virology CAT 2024/2025 — MKU MBMM 3333 MCQs with Answers")).toBe("Medical Virology CAT 2024/2025");
    expect(shortTitle("A long paper title " + "word ".repeat(30))).not.toContain("…"); // titles are shown whole
  });
  it("reads unit and year from the category", () => {
    expect(examUnit("Weekly Exam: Year 2: GIT Physiology")).toBe("GIT Physiology");
    expect(examUnit("Weekly Exam: Year 4: Surgery")).toBe("General Surgery");
    expect(examUnit("Year 4: Surgery")).toBe("General Surgery");
    expect(examYear("Weekly Exam: Year 2: GIT Physiology")).toBe(2);
    expect(examYear("Weekly Exam: Pathology")).toBeNull();
    expect(metaLine({ category: "Year 4: Surgery", title: "x", question_count: 30, exam_year: null })).toBe("General Surgery · Year 4 · 30 questions");
  });
  it("keeps year-scoped MCQ catalogues strictly within the selected year", () => {
    expect(catalogRowMatchesYear({ category: "Year 4: Surgery", title: "Surgery CAT 1" }, 4)).toBe(true);
    expect(catalogRowMatchesYear({ category: "Weekly Exam: Year 1: Aponeurosis - Anatomy", title: "Weekly Anatomy Exam" }, 4)).toBe(false);
    expect(catalogRowMatchesYear({ category: "Year 3: Pathology", title: "Pathology CAT" }, 4)).toBe(false);
    expect(catalogRowMatchesYear({ category: "Uncategorised", title: "General MCQs" }, 4)).toBe(false);
  });
  it("matches canonical unit-name variants without crossing units", () => {
    expect(sameExamUnit("Surgery", "General Surgery")).toBe(true);
    expect(sameExamUnit("Pediatrics", "Paediatrics")).toBe(true);
    expect(sameExamUnit("Pathology", "Surgery")).toBe(false);
  });
  it("recognises year-specific image spot exams", () => {
    const category = "Spot Exam: Year 1: Aponeurosis - Histology";
    expect(isSpotExam("Year 1: Aponeurosis - Histology Image Spot Exam", category)).toBe(true);
    expect(examUnit(category)).toBe("Aponeurosis - Histology");
    expect(examYear(category)).toBe(1);
    expect(shortTitle("Year 1: Aponeurosis - Histology Image Spot Exam", category)).toBe("Aponeurosis - Histology Spotters");
  });
  it("sends banks to practice and exams to the timed page", () => {
    expect(setPath({ id: "1", slug: "a-b", kind: "bank", title: "t" })).toBe("/mcqs/a-b");
    expect(setPath({ id: "1", slug: null, kind: "exam", title: "t" })).toBe("/exams/1/start");
    expect(setPath({ id: "2", slug: "past-paper-mcqs", kind: "past_paper", title: "Past Paper MCQs" })).toBe("/mcqs/past-paper-mcqs");
  });
});


describe("MCQ library destination classification", () => {
  const row = (kind: "exam" | "bank" | "past_paper") => ({
    id: "same-set", title: "Year 4 Surgery MCQs", slug: "year-4-surgery", category: "Year 4: Surgery",
    created_at: "2026-12-04", question_count: 30, kind, exam_year: null, university: "MKU",
  });
  it("keeps the past-paper filter while opening the set as self-paced MCQs", () => {
    const selected = preferredMcqCatalogRow(row("bank"), row("past_paper"));
    expect(selected.kind).toBe("past_paper");
    expect(setPath(selected)).toBe("/mcqs/year-4-surgery");
    expect(isTimedExamKind(selected.kind)).toBe(false);
  });
  it("prefers the MCQ bank over an exam-only catalogue row in the practice library", () => {
    expect(preferredMcqCatalogRow(row("exam"), row("bank")).kind).toBe("bank");
  });
});

import { shuffleOptions } from "@/lib/mcqSet";
describe("option shuffling", () => {
  const q = { question: "q", options: ["alpha", "bravo", "charlie", "delta"], correct_answer: 2 };
  it("keeps the answer key pointing at the same option", () => {
    for (const seed of ["a", "b", "c", "d", "e"]) {
      const [r] = shuffleOptions([q], seed);
      expect(r.options[r.correct_answer]).toBe("charlie");
      expect([...r.options].sort()).toEqual(["alpha", "bravo", "charlie", "delta"]);
    }
  });
  it("gives the same order for the same seed and leaves 'all of the above' questions alone", () => {
    expect(shuffleOptions([q], "x")).toEqual(shuffleOptions([q], "x"));
    const k = { question: "q", options: ["a1", "b1", "c1", "All of the above"], correct_answer: 3 };
    expect(shuffleOptions([k], "x")[0]).toEqual(k);
  });
});

describe("timed exam eligibility", () => {
  it("requires explicit Exam Center publication", () => {
    expect(isTimedExamKind("exam")).toBe(true);
    expect(isTimedExamKind("bank")).toBe(false);
    expect(isTimedExamKind("past_paper")).toBe(false);
    expect(isTimedExamKind(undefined)).toBe(false);
  });
});
