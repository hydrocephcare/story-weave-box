import { describe, expect, it } from "vitest";
import { assessTopicPage, isComprehensiveTopicPage } from "@/lib/topicQuality.js";

function completePage() {
  const section = (n) => ({
    h: "Teaching section " + n,
    p: "This explanatory paragraph establishes the clinical or scientific concept and explains its relevance to the topic in a clear, accurate way.",
    b: [
      "A distinct mechanism or defining feature is explained with its clinical relevance.",
      "A second important point is described and linked to interpretation or practical application.",
      "A third point explains a relevant limitation, complication or decision in context.",
      "A fourth point links the topic to a practical clinical decision, monitoring requirement or important safety consideration.",
    ],
  });
  return {
    medical: true,
    clinicalScope: "A clearly defined clinical entity and the population covered by this teaching page.",
    summary: "A useful plain-language introduction followed by a precise scientific definition of the topic and its scope.",
    aiReview: { status: "passed", model: "independent-reviewer", issues: [] },
    sections: Array.from({ length: 10 }, (_, i) => section(i + 1)),
    exam: Array.from({ length: 8 }, (_, i) => "Applied question " + i + " — a structured model answer with clinical reasoning."),
    faq: Array.from({ length: 3 }, (_, i) => ({ q: "Useful question number " + i + "?", a: "A substantive answer that explains the concept and why it matters clinically." })),
    mcqs: Array.from({ length: 8 }, (_, i) => ({ q: "Clinical question number " + i + "?", o: ["One", "Two", "Three", "Four", "Five"], a: 0, e: "The explanation gives a clear reason for the best answer." })),
    saqs: Array.from({ length: 3 }, (_, i) => ({ q: "Short answer question " + i, answer: "A structured model answer with enough detail to explain the relevant concept and its application." })),
    essays: [{ q: "Discuss the topic", answer: "A complete model essay answer with an explanation of the important concepts and their relevance." }],
  };
}

describe("shared comprehensive topic-page quality gate", () => {
  it("accepts a clinically reviewed page with substantive teaching and complete learning material", () => {
    const page = completePage();
    expect(isComprehensiveTopicPage(page)).toBe(true);
    expect(assessTopicPage(page).metrics.teachingWords).toBeGreaterThanOrEqual(700);
  });

  it("does not let question banks, FAQs or references compensate for thin teaching", () => {
    const page = completePage();
    page.sections = page.sections.map((section) => ({ ...section, p: "Short.", b: ["Short.", "Short.", "Short."] }));
    expect(assessTopicPage(page).issues).toContain("fewer_than_700_teaching_words");
    expect(isComprehensiveTopicPage(page)).toBe(false);
  });

  it("rejects a page without an independent clinical review", () => {
    const page = completePage();
    page.aiReview.status = "pending";
    expect(assessTopicPage(page).issues).toContain("independent_clinical_review_not_passed");
  });

  it("rejects missing model-answer questions even if the page has many images or links", () => {
    const page: any = completePage();
    page.saqs = [];
    page.visuals = Array.from({ length: 10 }, () => ({ title: "Image", credit: "Author", licence: "CC BY" }));
    expect(assessTopicPage(page).issues).toContain("fewer_than_3_model_answer_saqs");
  });
});
