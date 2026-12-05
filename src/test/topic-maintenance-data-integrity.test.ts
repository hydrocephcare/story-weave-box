import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("topic maintenance data integrity", () => {
  it("counts resources through canonical academic-unit relationships with a legacy fallback", () => {
    const source = fs.readFileSync("api/_lib/topicMaintenance.js", "utf8");
    expect(source).toContain("EXISTS (SELECT 1 FROM public.units u WHERE u.id=a.unit_id AND u.academic_year_id=ay.id)");
    expect(source).toContain("a.unit_id IS NULL");
    expect(source).toContain("m.unit_id IS NULL");
  });

  it("never deletes MCQ review history during a question-bank top-up", () => {
    const source = fs.readFileSync("api/_lib/topicMaintenance.js", "utf8");
    expect(source).not.toContain("DELETE FROM public.mcq_review_log");
    expect(source).toContain("const merged=[...have,...placeNewQuestions");
  });

  it("merges flashcards instead of replacing an existing deck", () => {
    const source = fs.readFileSync("api/_lib/topicMaintenance.js", "utf8");
    expect(source).toContain("mergeFlashcards(upgrade.cards,cards)");
    expect(source).toContain("JSON.stringify(mergedCards)");
  });
});
