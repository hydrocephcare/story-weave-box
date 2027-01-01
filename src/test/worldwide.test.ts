import { describe, expect, it } from "vitest";
import { worldBody, worldTitle } from "@/lib/worldText.js";
import { stageToYear, tidyUniversity, allCountries } from "@/lib/profileForm";
import { campusPlan, forReader, hasPlan, setCampusPlan } from "@/lib/campus";
// @ts-expect-error a plain server file
import { shape } from "../../functions/api/institutions.js";

describe("material for readers anywhere", () => {
  it("leaves one university, its years, codes and lecturers out of titles", () => {
    expect(worldTitle("MKU MBPE 4300 Paediatrics: 50 First-Semester Clinical MCQs")).toBe("Paediatrics: 50 First-Semester Clinical MCQs");
    expect(worldTitle("Obstetric History Taking: A Practical Guide for MBChB Year 4")).toBe("Obstetric History Taking: A Practical Guide");
    expect(worldTitle("Year 4 Psychiatry CAT June 2023 (Dr. Araka)")).toBe("Psychiatry CAT June 2023");
  });
  it("keeps titles that only look similar", () => {
    for (const t of ["Biochemistry End-of-Year 2020 — Past Paper", "Lassa fever: first-year mortality", "Malaria in pregnancy", "End Year 2024 exam"]) expect(worldTitle(t)).toBe(t);
  });
  it("drops a printed letterhead and keeps the teaching", () => {
    const out = worldBody("# STROKE\n*Dr. Lilian Bosire — MKU Lecturer, Pathologist*\n**Mount Kenya University — School of Medicine**\nDr. Virchow described three factors.\nGive 5 mg/kg at once.\n| Year 4 | 10 mg |");
    expect(out).not.toMatch(/MKU|Mount Kenya|Bosire/);
    expect(out).toContain("Dr. Virchow described three factors.");
    expect(out).toContain("Give 5 mg/kg at once.");
    expect(out).toContain("| Year 4 | 10 mg |");
  });
  it("shows the originals only to students of a university whose plan we hold", () => {
    expect(hasPlan("Mount Kenya University")).toBe(true);
    expect(hasPlan("University of Amsterdam")).toBe(false);
    setCampusPlan(true); expect(forReader("MKU Year 4 Surgery")).toBe("MKU Year 4 Surgery");
    setCampusPlan(false); expect(campusPlan()).toBe(false); expect(forReader("MKU Year 4 Surgery")).toBe("Surgery");
  });
});
describe("registering at any university", () => {
  it("keeps what was typed and completes the well-known short names", () => {
    expect(tidyUniversity("  Wollo   University ")).toBe("Wollo University");
    expect(tidyUniversity("uon")).toBe("University of Nairobi");
    expect(stageToYear("4")).toBe(4); expect(stageToYear("done")).toBeNull();
    expect(allCountries().length).toBeGreaterThan(190);
  });
  it("puts the best name first and drops places that do not match", () => {
    const org = (value: string, code: string) => ({ status: "active", types: ["education"], names: [{ value, lang: "en", types: ["ror_display", "label"] }], locations: [{ geonames_details: { name: "X", country_name: "The Netherlands", country_code: code } }] });
    const out = shape([org("University of Lille", "FR"), org("Amsterdam University of the Arts", "NL"), org("University of Amsterdam", "NL")], "KE", "amster");
    expect(out.map((o: { name: string }) => o.name)).toEqual(["University of Amsterdam", "Amsterdam University of the Arts"]);
    expect(out[0].country).toBe("Netherlands");
  });
});
