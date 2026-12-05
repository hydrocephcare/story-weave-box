import { describe, expect, it } from "vitest";
import { findExactTopicMatch, matchTopicIndex, rankTopicMatches } from "@/lib/topicSearchMatch";

const topics = [
  { s: "rheumatoid-arthritis", n: "Rheumatoid Arthritis", a: ["RA"], ai: 1, d: 2 },
  { s: "rheumatic-heart-disease", n: "Rheumatic Heart Disease", a: [], ai: 1, d: 3 },
  { s: "hypertension", n: "Hypertension", a: ["HTN", "High blood pressure"], ai: 1, d: 4 },
  { s: "systemic-lupus-erythematosus", n: "Systemic Lupus Erythematosus", a: ["SLE"], ai: 1, d: 12 },
  { s: "systemic-lupus-erythematosus-sle", n: "Systemic Lupus Erythematosus SLE", a: [], ai: 1, d: 0 },
  { s: "structural-causes", n: "Structural Causes", a: ["PALM"], ai: 0, d: 20 },
  { s: "aponeurosis", n: "Aponeurosis", a: [], ai: 0, d: 28 },
];

describe("medical topic search relevance", () => {
  it("ranks an exact title above every approximate match", () => {
    expect(rankTopicMatches("Rheumatoid Arthritis", topics)[0]).toMatchObject({ topic: { s: "rheumatoid-arthritis" }, kind: "exact-title", score: 1 });
  });

  it("matches an explicitly approved alias exactly", () => {
    expect(rankTopicMatches("HTN", topics)[0]).toMatchObject({ topic: { s: "hypertension" }, kind: "exact-alias" });
  });

  it("matches a recognised disease initialism", () => {
    expect(matchTopicIndex("SLE", topics)[0]?.s).toBe("systemic-lupus-erythematosus");
  });

  it("prefers the canonical article over a duplicate title with a redundant acronym", () => {
    expect(matchTopicIndex("Systemic Lupus Erythematosus SLE", topics)[0]?.s).toBe("systemic-lupus-erythematosus");
  });

  it("corrects a close medical spelling error", () => {
    expect(matchTopicIndex("rheumatiod arthritis", topics)[0]?.s).toBe("rheumatoid-arthritis");
  });

  it("matches a specific anatomical phrase to its relevant topic", () => {
    expect(matchTopicIndex("palmar aponeurosis", topics)[0]?.s).toBe("aponeurosis");
  });

  it("corrects a typo in a multi-word anatomical phrase", () => {
    expect(matchTopicIndex("Palma aponeurosis", topics)[0]?.s).toBe("aponeurosis");
  });

  it("never lets the PALM acronym capture a longer phrase", () => {
    expect(matchTopicIndex("PALM aponeurosis", topics).some((topic) => topic.s === "structural-causes")).toBe(false);
  });

  it("does not promote an unrelated word to a random topic", () => {
    expect(matchTopicIndex("apple", topics)).toEqual([]);
  });

  it("does not expose fuzzy matches as safe AI navigation targets", () => {
    expect(findExactTopicMatch("rheumatiod arthritis", topics)).toBeNull();
    expect(findExactTopicMatch("Rheumatoid Arthritis", topics)?.s).toBe("rheumatoid-arthritis");
    expect(findExactTopicMatch("Systemic Lupus Erythematosus SLE", topics)?.s).toBe("systemic-lupus-erythematosus");
    expect(findExactTopicMatch("SLE", topics)?.s).toBe("systemic-lupus-erythematosus");
  });
});
