import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { PAGE_META, isKnownPath, isPrivatePath, plainTitle, searchTitle } from "@/lib/pageMeta";

describe("search details of fixed pages", () => {
  it("gives every page its own title and description, at a length Google shows", () => {
    const all = Object.values(PAGE_META);
    expect(new Set(all.map((p) => p.title)).size).toBe(all.length);
    expect(new Set(all.map((p) => p.description)).size).toBe(all.length);
    for (const p of all) { expect(p.title.length, p.title).toBeLessThanOrEqual(62); expect(p.description.length, p.title).toBeGreaterThan(70); expect(p.description.length, p.description).toBeLessThanOrEqual(155); }
  });
  it("gives search engines real text on the pages about the site", () => {
    for (const p of ["/about-us", "/contact", "/privacy", "/partners"]) expect(PAGE_META[p].text.join(" ").split(/\s+/).length, p).toBeGreaterThan(70);
  });
  it("only links to addresses that exist", () => {
    for (const p of Object.values(PAGE_META)) for (const l of p.links) expect(isKnownPath(l), l).toBe(true);
  });
  it("knows every route in the app, and nothing else", () => {
    const routes = [...fs.readFileSync("src/App.tsx", "utf8").matchAll(/<Route\s[^>]*?path="(\/[^"]*)"/g)].map((m) => m[1]);
    expect(routes.length).toBeGreaterThan(100);
    for (const r of routes) {
      const sample = r.replace("/course/:course", "/course/nursing").replace(":yearNumber", "3").replace(":questionNumber", "2").replace(":year", "year-1").replace(/\/\*$/, "/part").replace(/:\w+/g, "sample");
      expect(isKnownPath(sample), sample).toBe(true);
    }
    for (const bad of ["/this-page-does-not-exist", "/wp-login.php", "/year/9", "/blog/a/b/c", "/dashboards"]) expect(isKnownPath(bad), bad).toBe(false);
  });
  it("keeps the student's own pages out of search but not the public ones", () => {
    expect(isPrivatePath("/dashboard")).toBe(true);
    expect(isPrivatePath("/study-map/heart")).toBe(true);
    expect(isPrivatePath("/learning-intelligence")).toBe(false);
    for (const p of Object.keys(PAGE_META)) expect(isPrivatePath(p), p).toBe(false);
  });
});

describe("titles of notes and question sets", () => {
  it("reads like a person wrote it", () => {
    expect(searchTitle("Neonatal Sepsis", "Year 4: Paediatrics")).toBe("Neonatal Sepsis | Year 4 Paediatrics Notes");
    expect(searchTitle("Cell Injury, Adaptation & Death. — MCQ Bank", "Year 3: General Pathology", "mcqs")).toBe("Cell Injury, Adaptation & Death MCQs | Year 3");
    expect(plainTitle("PAEDIATRIC HISTORY TAKING AND EXAMINATION")).toBe("Paediatric History Taking and Examination");
    expect(plainTitle("Obesity Types, Causes and Treatments — Notes | OmpathStudy")).toBe("Obesity Types, Causes and Treatments");
  });
  it("never runs past what a search result shows", () => {
    const long = "Chest X-ray Interpretation Guide: ABCDE Approach for Medical Students and Junior Doctors: MCQs";
    for (const k of ["note", "mcqs", "flashcards", "essays"] as const) { const t = searchTitle(long, "Year 3: Introduction to Clinical Techniques", k); expect(t.length).toBeLessThanOrEqual(62); expect(t).not.toMatch(/\b(and|for|of)( MCQs)?$/); }
  });
  it("keeps the date of a weekly exam, the only thing that tells two weeks apart", () => {
    const t = (d: string) => searchTitle(`Weekly Year 3: Medical Microbiology II: Virology and Mycology Exam - ${d} (Sections B & C)`, "", "essays");
    expect(t("November 20, 2026")).toBe("Medical Microbiology II Essays, 20 Nov 2026 | Year 3");
    expect(t("27 November 2026")).toContain("27 Nov 2026");
    expect(t("November 20, 2026").length).toBeLessThanOrEqual(62);
  });
});
