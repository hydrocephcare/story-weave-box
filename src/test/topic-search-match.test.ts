import { describe, expect, it } from "vitest";
import { matchTopicIndex } from "@/lib/topicSearchMatch";

const topics = [
  { s: "rheumatoid-arthritis", n: "Rheumatoid Arthritis", a: ["RA"], ai: 1, d: 2 },
  { s: "rheumatic-heart-disease", n: "Rheumatic Heart Disease", a: [], ai: 1, d: 3 },
  { s: "hypertension", n: "Hypertension", a: ["HTN", "High blood pressure"], ai: 1, d: 4 },
  { s: "systemic-lupus-erythematosus", n: "Systemic Lupus Erythematosus", a: [], ai: 1, d: 12 },
  { s: "systemic-lupus-erythematosus-sle", n: "Systemic Lupus Erythematosus SLE", a: [], ai: 1, d: 0 },
  { s: "structural-causes", n: "Structural Causes", a: ["PALM"], ai: 0, d: 20 },
  { s: "aponeurosis", n: "Aponeurosis", a: [], ai: 0, d: 28 },
];

describe("medical topic search matching", () => {
  it("finds an exact topic name", () => {
    expect(matchTopicIndex("Rheumatoid Arthritis", topics)[0]?.s).toBe("rheumatoid-arthritis");
  });

  it("finds an approved abbreviation", () => {
    expect(matchTopicIndex("HTN", topics)[0]?.s).toBe("hypertension");
  });

  it("resolves a disease by its initialism even when the alias list is incomplete", () => {
    expect(matchTopicIndex("SLE", topics)[0]?.s).toBe("systemic-lupus-erythematosus");
  });

  it("prefers the canonical article over a duplicate slug that repeats its abbreviation", () => {
    expect(matchTopicIndex("Systemic Lupus Erythematosus SLE", topics)[0]?.s).toBe("systemic-lupus-erythematosus");
  });

  it("corrects a close spelling error without requiring a manual alias", () => {
    expect(matchTopicIndex("rheumatiod arthritis", topics)[0]?.s).toBe("rheumatoid-arthritis");
  });

  it("matches a specific anatomical phrase to its relevant topic", () => {
    expect(matchTopicIndex("palmar aponeurosis", topics)[0]?.s).toBe("aponeurosis");
  });

  it("corrects a typo in an anatomical phrase without matching the PALM acronym", () => {
    expect(matchTopicIndex("Palma aponeurosis", topics)[0]?.s).toBe("aponeurosis");
  });

  it("does not let a short acronym capture a longer unrelated phrase", () => {
    expect(matchTopicIndex("PALM aponeurosis", topics).some((topic) => topic.s === "structural-causes")).toBe(false);
  });

  it("does not turn an unrelated word into a random medical topic", () => {
    expect(matchTopicIndex("apple", topics)).toEqual([]);
  });
});
