import { describe, expect, it } from "vitest";
import { parseTopicIntentAnswer } from "@/lib/topicIntentAnswer";

describe("search AI topic intent", () => {
  it("extracts a canonical medical topic from the first line", () => {
    expect(parseTopicIntentAnswer("TOPIC: Rheumatoid arthritis\\n- An autoimmune inflammatory arthritis.")).toEqual({
      topic: "Rheumatoid arthritis",
      notMedical: false,
      answer: "- An autoimmune inflammatory arthritis.",
    });
  });

  it("recognizes clearly non-medical terms and does not suggest a topic page", () => {
    expect(parseTopicIntentAnswer("NOT_MEDICAL: Apple is not clearly a medical term. What context do you mean?")).toEqual({
      topic: null,
      notMedical: true,
      answer: "Apple is not clearly a medical term. What context do you mean?",
    });
  });

  it("does not treat a topic mentioned later in the answer as a control label", () => {
    expect(parseTopicIntentAnswer("This could relate to rheumatoid arthritis.")).toEqual({
      topic: null,
      notMedical: false,
      answer: "This could relate to rheumatoid arthritis.",
    });
  });
});
