import { describe, expect, it } from "vitest";
import {
  buildCurriculumIndex,
  canonicalYear4SpecialtyName,
  canonicalizeYear4Unit,
  resolveCurriculumUnit,
  rotateUnitsByYear,
} from "../../api/_lib/examCurriculum.js";

const index = buildCurriculumIndex([
  { id: "y1-anatomy", name: "Anatomy", slug: "anatomy", academic_year_id: "ay1", year_number: 1 },
  { id: "y1-histology", name: "Aponeurosis - Histology", slug: "aponeurosis-histology", academic_year_id: "ay1", year_number: 1 },
  { id: "y2-physiology", name: "Physiology", slug: "physiology", academic_year_id: "ay2", year_number: 2 },
  { id: "y3-pathology", name: "General Pathology", slug: "general-pathology", academic_year_id: "ay3", year_number: 3 },
  { id: "y4-surgery", name: "General Surgery", slug: "general-surgery", academic_year_id: "ay4", year_number: 4 },
  { id: "y4-paeds-legacy", name: "Paediatrics", slug: "paediatrics", academic_year_id: "ay4", year_number: 4 },
  { id: "y4-paeds", name: "Pediatrics and Child Health", slug: "pediatrics-child-health", academic_year_id: "ay4", year_number: 4 },
]);

describe("canonical exam curriculum resolution", () => {
  it("prefers the persisted unit_id", () => {
    expect(resolveCurriculumUnit({ unit_id: "y3-pathology", category: "Year 4: Surgery" }, index)?.id).toBe("y3-pathology");
  });

  it("resolves legacy year-prefixed categories to the correct academic year", () => {
    expect(resolveCurriculumUnit({ category: "Year 4: Paediatrics" }, index)?.id).toBe("y4-paeds");
    expect(resolveCurriculumUnit({ category: "Year 4: Surgery" }, index)?.id).toBe("y4-surgery");
    expect(resolveCurriculumUnit({ category: "Weekly Exam: Year 3: General Pathology" }, index)?.yearNumber).toBe(3);
    expect(resolveCurriculumUnit({ category: "Year 1: Anatomy", unit: "Human Anatomy I" }, index)?.id).toBe("y1-anatomy");
    expect(resolveCurriculumUnit({ category: "Year 1: Aponeurosis - Histology", unit: "Human Anatomy I" }, index)?.id).toBe("y1-histology");
  });

  it("merges Year 4 surgery and paediatrics aliases into canonical specialties", () => {
    expect(canonicalYear4SpecialtyName("Surgery")).toBe("general surgery");
    expect(canonicalYear4SpecialtyName("General Surgery")).toBe("general surgery");
    expect(canonicalYear4SpecialtyName("Paediatrics")).toBe("pediatrics and child health");
    expect(canonicalYear4SpecialtyName("Pediatrics and Child Health")).toBe("pediatrics and child health");
    expect(canonicalYear4SpecialtyName("Psychiatry")).toBe("mental health psychiatry");
  });

  it("maps explicit legacy Year 4 unit IDs to canonical specialty units", () => {
    expect(canonicalizeYear4Unit(index.byId.get("y4-paeds-legacy"), index)?.id).toBe("y4-paeds");
    expect(canonicalizeYear4Unit(index.byId.get("y4-surgery"), index)?.id).toBe("y4-surgery");
  });

  it("does not infer an academic year from a title or an ambiguous unit name", () => {
    expect(resolveCurriculumUnit({ title: "Year 4 Surgery Final", category: "Unmapped legacy unit" }, index)).toBeNull();
    expect(resolveCurriculumUnit({ category: "Physiology" }, index)).toBe(index.byId.get("y2-physiology"));
  });

  it("rotates across years before selecting a second unit from the same year", () => {
    const candidates = [
      { unit: { id: "y3-a", yearNumber: 3, name: "A" } },
      { unit: { id: "y3-b", yearNumber: 3, name: "B" } },
      { unit: { id: "y4-a", yearNumber: 4, name: "C" } },
      { unit: { id: "y1-a", yearNumber: 1, name: "D" } },
    ];
    const selected = rotateUnitsByYear(candidates, 3, new Map(), () => 1);
    expect(selected.map((x) => x.unit.yearNumber).sort()).toEqual([1, 3, 4]);
  });
});
