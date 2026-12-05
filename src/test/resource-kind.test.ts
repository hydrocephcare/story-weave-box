import { describe, expect, it } from "vitest";
import { kindFrom } from "@/lib/resource-kind";

describe("homepage resource labels", () => {
  it("labels CAT resources as CATs", () => {
    expect(kindFrom("Year 4 Gynaecology CAT Revision: 15 SAQs and 5 LAQs")).toBe("CAT");
  });

  it("labels question banks as MCQ banks", () => {
    expect(kindFrom("Surgery Question Bank: 12 Clinical MCQs")).toBe("MCQ bank");
  });

  it("labels Section B and C written practice correctly", () => {
    expect(kindFrom("Section B Short Answer and Section C Long Answer Questions")).toBe("Essay / SAQ");
  });

  it("preserves past-paper precedence over question-bank wording", () => {
    expect(kindFrom("Year 4 Main Examination MCQ Past Paper")).toBe("Past paper");
  });

  it("keeps ordinary revision pages as study notes", () => {
    expect(kindFrom("Abnormal Uterine Bleeding")).toBe("Study note");
  });
});
