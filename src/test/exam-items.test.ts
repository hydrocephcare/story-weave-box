import { describe, expect, it } from "vitest";
import { buildItems, daysUntil, paperDate, semesterOf, unitsByExam } from "@/lib/examItems";
import { mcqTopics } from "@/lib/mcqTopics";

describe("exam dates and units", () => {
  it("reads the date a paper was sat, and is not misled by ordinary words", () => {
    expect(paperDate("End of First Trimester Examination (27 November 2018)")).toEqual({ month: 11, day: 27, year: 2018 });
    expect(paperDate("Year 4 Psychiatry CAT June 2023 (Dr. Araka)")).toEqual({ month: 6, day: null, year: 2023 });
    expect(paperDate("Anatomy CAT 2 12/10/2024")).toEqual({ month: 10, day: 12, year: 2024 });
    expect(paperDate("Drugs that may cause ulcers")).toBeNull();
    expect(paperDate("Surgery 2019 Main Examination")).toBeNull();
  });
  it("reads semesters written as words", () => { expect(semesterOf("End of First Trimester Examination", "")).toBe(1); expect(semesterOf("Paediatrics End of Semester 2, October 2022", "")).toBe(2); });
  it("counts to the next time the date comes round", () => {
    const now = new Date(2026, 11, 27);
    expect(daysUntil({ month: 1, day: 10, year: 2020 }, now)).toBe(14);
    expect(daysUntil({ month: 12, day: 24, year: 2020 }, now)).toBe(0);
    expect(daysUntil({ month: 11, day: 27, year: 2018 }, now)).toBeGreaterThan(300);
  });
  it("puts the unit with the nearest exam first", () => {
    const row = (id: string, title: string, category: string) => ({ id, title, slug: id, category, created_at: "", question_count: 5, kind: "past_paper" as const, exam_year: null, university: null });
    const units = unitsByExam(buildItems([row("a", "Surgery CAT 1 November 2020", "Year 4: Surgery"), row("b", "Psychiatry CAT 2 January 2022", "Year 4: Psychiatry"), row("c", "Medicine CAT 1", "Year 4: Internal Medicine")], [], []), new Date(2026, 11, 27));
    expect(units[0].unit).toContain("Psychiatry"); expect(units[0].cuts).toEqual(["CAT 2"]); expect(units[2].next).toBeNull();
  });
  it("joins the parts of one topic when a unit has no outline", () => {
    const sets = ["Malaria (Part 1)", "Malaria: set 2", "Amoebiasis"].map((title) => ({ title, category: "Year 2: Parasitology" }));
    expect(mcqTopics(sets, (s) => s.title).map((t) => [t.title, t.items.length])).toEqual([["Amoebiasis", 1], ["Malaria", 2]]);
  });
});
