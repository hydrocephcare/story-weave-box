import { describe, expect, it } from "vitest";
import { resourceBelongsToAcademicUnit } from "@/lib/resource-unit";

const surgery = { id: "y4-surgery", name: "General Surgery", yearNumber: 4, categories: ["Year 4: General Surgery", "Year 4: Surgery"] };

describe("academic unit resource membership", () => {
  it("uses the canonical unit ID when one is present", () => {
    expect(resourceBelongsToAcademicUnit({ unit_id: "y4-surgery", category: "Year 1: Anatomy" }, surgery)).toBe(true);
    expect(resourceBelongsToAcademicUnit({ unit_id: "y4-surgery", academic_year: 1 }, surgery)).toBe(false);
    expect(resourceBelongsToAcademicUnit({ unit_id: "y1-anatomy", category: "Year 4: Surgery" }, surgery)).toBe(false);
  });

  it("accepts exact year-prefixed legacy category aliases", () => {
    expect(resourceBelongsToAcademicUnit({ category: "Year 4: Surgery" }, surgery)).toBe(true);
    expect(resourceBelongsToAcademicUnit({ category: "Year 1: Anatomy" }, surgery)).toBe(false);
    expect(resourceBelongsToAcademicUnit({ category: "Year 3: Pathology" }, surgery)).toBe(false);
    expect(resourceBelongsToAcademicUnit({ category: "Year 4: Surgery", academic_year: 1 }, surgery)).toBe(false);
  });

  it("requires an explicit matching year when matching by unit name", () => {
    expect(resourceBelongsToAcademicUnit({ unit: "General Surgery", academic_year: 4 }, surgery)).toBe(true);
    expect(resourceBelongsToAcademicUnit({ unit: "General Surgery", academic_year: 1 }, surgery)).toBe(false);
    expect(resourceBelongsToAcademicUnit({ unit: "General Surgery" }, surgery)).toBe(false);
    expect(resourceBelongsToAcademicUnit({ unit: "Anatomy", academic_year: 4 }, surgery)).toBe(false);
  });

  it("allows a unit-name fallback only when the curriculum name is unique", () => {
    expect(resourceBelongsToAcademicUnit({ unit: "General Surgery" }, { ...surgery, allowUnitNameFallback: true })).toBe(true);
    expect(resourceBelongsToAcademicUnit({ unit: "General Surgery" }, surgery)).toBe(false);
    expect(resourceBelongsToAcademicUnit({ unit: "General Surgery", academic_year: 6 }, { ...surgery, allowUnitNameFallback: true })).toBe(false);
    expect(resourceBelongsToAcademicUnit({ unit: "Senior Clerkship in General Surgery" }, { ...surgery, allowUnitNameFallback: true })).toBe(false);
  });
});
