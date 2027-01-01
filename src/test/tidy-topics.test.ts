import { describe, expect, it } from "vitest";
import { fitsShort, mergeBodies, settleMoves } from "../../scripts/topics/tidy-topics.mjs";
import aliases from "../../public/topics/aliases.json";
import { headingsFor, kindOf } from "../../supabase/functions/_shared/topicAi.js";
import { draftPage } from "@/lib/topics";

describe("topic names", () => {
  it("opens the page a short name means", () => {
    const a = aliases as Record<string, string>;
    expect([a.hiv, a.aids, a.tb, a.pe, a.af]).toEqual(["hiv-and-aids", "hiv-and-aids", "tuberculosis", "pulmonary-embolism", "atrial-fibrillation"]);
  });
  it("knows when letters cannot stand for a name", () => {
    expect(fitsShort("hiv", "Kaposi Sarcoma")).toBe(false);
    expect(fitsShort("aub", "Abnormal Uterine Bleeding")).toBe(true);
    expect(fitsShort("tb", "Tuberculosis")).toBe(true);
  });
  it("finishes when two old moves point at each other", () => {
    const moved = { anemia: "anaemia", anaemia: "anemia", x: "y", y: "x", old: "anaemia" };
    expect(settleMoves(moved, new Set(["anemia"]))).toEqual({ anaemia: "anemia", old: "anemia" });
  });
  it("joins copies without repeating anything", () => {
    const q = { q: "What is it?", o: ["a", "b"], a: 0 };
    expect(mergeBodies({ s: "x", qs: [q] }, [{ s: "y", qs: [q, { ...q, q: "Another one?" }] }]).qs).toHaveLength(2);
  });
});
describe("what a page must cover", () => {
  it("reads the topic before the unit it is filed under", () => {
    expect(kindOf("Biochemistry & genetics", "Albinism")).toBe("disease");
    expect(kindOf("Paediatrics", "Carbamazepine")).toBe("pharmacology");
    expect(kindOf("Microbiology & immunology", "Phagocytosis")).toBe("physiology");
  });
  it("asks different things of a sarcoma, a lipoma and a genetic disease", () => {
    expect(headingsFor("Pathology", "Osteosarcoma").join()).toMatch(/Biopsy.*limb salvage/);
    expect(headingsFor("Pathology", "Lipoma").join()).toMatch(/suggest malignancy.*When to leave it/);
    expect(headingsFor("Biochemistry & genetics", "Albinism")).toContain("Genetics and inheritance");
  });
  it("never shows a thin draft, and marks an unchecked one", () => {
    expect(draftPage({ summary: "x".repeat(50), sections: [{ h: "A", p: "short" }] })).toBeNull();
    const s = { h: "Regulation", b: ["one point", "another point"] };
    expect(draftPage({ summary: "x".repeat(50), sections: [s, s, s, s] })?.unchecked).toBe(true);
  });
});
