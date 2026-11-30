import { describe, expect, it } from "vitest";
import { matchTopicIndex } from "@/lib/topicSearchMatch";

const topics = [
  { s: "rheumatoid-arthritis", n: "Rheumatoid Arthritis", a: ["RA"], ai: 1, d: 2 },
  { s: "rheumatic-heart-disease", n: "Rheumatic Heart Disease", a: [], ai: 1, d: 3 },
  { s: "hypertension", n: "Hypertension", a: ["HTN", "High blood pressure"], ai: 1, d: 4 },
];

describe("medical topic search matching", () => {
  it("finds an exact topic name", () => {
    expect(matchTopicIndex("Rheumatoid Arthritis", topics)[0]?.s).toBe("rheumatoid-arthritis");
  });

  it("finds an approved abbreviation", () => {
    expect(matchTopicIndex("HTN", topics)[0]?.s).toBe("hypertension");
  });

  it("corrects a close spelling error without requiring a manual alias", () => {
    expect(matchTopicIndex("rheumatiod arthritis", topics)[0]?.s).toBe("rheumatoid-arthritis");
  });

  it("does not turn an unrelated word into a random medical topic", () => {
    expect(matchTopicIndex("apple", topics)).toEqual([]);
  });
});
