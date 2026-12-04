import { describe, expect, it } from "vitest";
import { matchCurriculumEvidence } from "@/lib/topicRevision";

describe("curriculum-aware MCQ revision mapping", () => {
  it("maps an IMCI fast-breathing threshold question to the paediatrics curriculum unit", async () => {
    const match = await matchCurriculumEvidence({
      question: "According to IMCI, what respiratory-rate threshold defines fast breathing in a 9-month-old child?",
      options: ["At least 40 breaths/minute", "At least 50 breaths/minute", "At least 60 breaths/minute", "At least 30 breaths/minute"],
      correctAnswer: "At least 50 breaths/minute",
      explanation: "The threshold for children aged 2 to 12 months is 50 breaths per minute or more.",
      category: "Paediatrics",
    });

    expect(match?.unit).toBe("Paediatrics & Child Health");
    expect(match?.tag).toBe("pneumonia");
    expect(match?.fact).toContain("Fast breathing thresholds");
  });
});
