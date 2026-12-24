import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module shared with the server
import { assessContribution, cleanContribution, sketchOf, similarity, textHash, guessYear, guessAssessment, classifyKind } from "../../api/_lib/paperIngest.js";
import { currentSemester, cutOf, semesterOf } from "@/pages/ExamRevisionHub";

const paper = (extra = "") => `MOUNT KENYA UNIVERSITY\nSCHOOL OF MEDICINE\nMBSG 4640 General Surgery CAT 2 2025 Year 4\nTime allowed: 2 hours. Attempt all questions.\n${extra}\n` + Array.from({ length: 12 }, (_, i) => `${i + 1}. A 45 year old man presents with abdominal pain number ${i}. What is the most likely diagnosis?\n a) Appendicitis\n b) Cholecystitis\n c) Pancreatitis\n d) Perforated ulcer\n`).join("\n");

describe("assessContribution", () => {
  it("files an MKU surgery CAT 2 paper", () => {
    const r = assessContribution({ text: paper(), fileName: "surgery cat 2.pdf" });
    expect(r.ok).toBe(true);
    expect(r).toMatchObject({ unit: "General Surgery", assessment: "CAT 2", year: 4, examYear: "2025", kind: "mcq", university: "Mount Kenya University (MKU)" });
  });
  it("accepts a non-medical question paper too", () => {
    const text = "Diploma in Information Technology\nDatabase Systems Exam 2024\nAttempt all questions.\n" + Array.from({ length: 8 }, (_, i) => `${i + 1}. Define normalisation and explain why it matters in database design number ${i}?`).join("\n");
    const r = assessContribution({ text, fileName: "dbms.docx" });
    expect(r.ok).toBe(true);
    expect(r.unit).toBe("Information Technology");
  });
  it("declines text that is not a question paper", () => {
    const r = assessContribution({ text: "Lorem ipsum dolor sit amet. ".repeat(60), fileName: "notes.pdf" });
    expect(r.ok).toBe(false);
  });
  it("declines an empty scan", () => expect(assessContribution({ text: "  ", fileName: "x.pdf" }).ok).toBe(false));
  it("removes links, emails and phone numbers but keeps years", () => {
    const out = cleanContribution("Visit https://spam.example now. mail me a.b@x.com call 0712 345 678. Papers 2019 2020 2021");
    expect(out).not.toMatch(/spam|@|0712/);
    expect(out).toContain("2019 2020 2021");
  });
});

describe("duplicate detection", () => {
  it("sees the same paper retyped with different spacing and numbering", () => {
    const a = sketchOf(paper());
    const b = sketchOf(paper().replace(/\n/g, "\n\n").replace(/(\d+)\./g, "Q$1)"));
    expect(similarity(a, b)).toBeGreaterThan(0.8);
    expect(textHash(paper())).toBe(textHash(paper().toUpperCase()));
  });
  it("does not confuse different papers", () => {
    const other = Array.from({ length: 12 }, (_, i) => `${i + 1}. Describe the management of preeclampsia stage ${i} in a rural hospital setting including magnesium sulphate use?`).join("\n");
    expect(similarity(sketchOf(paper()), sketchOf(other))).toBeLessThan(0.3);
  });
});

describe("guessers", () => {
  it("reads year from a course code", () => expect(guessYear("MBOG 4211 paper", "")).toBe(4));
  it("reads the end exam", () => expect(guessAssessment("End of semester examination", "")).toBe("End of semester exam"));
  it("does not file everything under Internal Medicine because of the school name", async () => {
    const r = assessContribution({ text: "SCHOOL OF MEDICINE\nChemical Pathology MCQs for exam preparation\n" + Array.from({ length: 10 }, (_, i) => `${i + 1}. Which enzyme is raised in case ${i}?`).join("\n"), fileName: "chemical-pathology-mcqs.pdf" });
    expect(r.unit).toBe("Chemical Pathology");
  });
  it("ignores the degree name and reads written years", () => {
    const r = assessContribution({ text: "UNIVERSITY OF NAIROBI\nFIRST YEAR MID-SEMESTER EXAMINATIONS FOR THE DEGREE OF BACHELOR OF MEDICINE AND SURGERY\nHuman Physiology\n" + Array.from({ length: 10 }, (_, i) => `${i + 1}. Explain the role of the nephron in physiology topic ${i}?`).join("\n"), fileName: "mid sem 2019.pdf" });
    expect(r.unit).toBe("Physiology");
    expect(r.year).toBe(1);
    expect(r.university).toBe("University of Nairobi (UoN)");
  });
  it("tells written from mcq", () => expect(classifyKind("1. Explain shock?\n2. Discuss sepsis?\n3. Outline burns care?")).toBe("written"));
});

describe("revision hub helpers", () => {
  it("picks the current semester from the month", () => {
    expect(currentSemester(new Date("2026-12-24"))).toBe(1);
    expect(currentSemester(new Date("2027-02-10"))).toBe(2);
    expect(currentSemester(new Date("2027-06-01"))).toBe(3);
  });
  it("sorts papers into cuts", () => {
    expect(cutOf("Surgery CAT 3 2024", "Year 4: Surgery", "past_paper")).toBe("CAT 3");
    expect(cutOf("Main exam 2023", "Year 4", "past_paper")).toBe("End of semester exam");
    expect(cutOf("Weekly Surgery Exam", "Weekly Exam", "exam")).toBe("Practice and weekly exams");
    expect(semesterOf("Semester 2 CAT", "")).toBe(2);
  });
});
