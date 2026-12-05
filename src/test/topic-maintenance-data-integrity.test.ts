import { describe, expect, it } from "vitest";
import fs from "node:fs";

describe("topic maintenance data integrity", () => {
  const maintenance = fs.readFileSync("api/_lib/topicMaintenance.js", "utf8");
  const flashcardMerge = fs.readFileSync("api/_lib/flashcardMerge.js", "utf8");

  it("counts resources through canonical academic-unit relationships with a legacy fallback", () => {
    expect(maintenance).toContain("EXISTS (SELECT 1 FROM public.units u WHERE u.id=a.unit_id AND u.academic_year_id=ay.id)");
    expect(maintenance).toContain("a.unit_id IS NULL");
    expect(maintenance).toContain("m.unit_id IS NULL");
  });

  it("never deletes MCQ review history during a question-bank top-up", () => {
    expect(maintenance).not.toContain("DELETE FROM public.mcq_review_log");
    expect(maintenance).toContain("placeNewQuestions");
    expect(maintenance).toContain("const merged=[...have,...placeNewQuestions");
  });

  it("merges flashcards through the dedicated append-only helper", () => {
    expect(maintenance).toContain('import { mergeFlashcards } from "./flashcardMerge.js"');
    expect(maintenance).toContain("mergeFlashcards(upgrade.cards,cards)");
    expect(maintenance).toContain("JSON.stringify(mergedCards)");
    expect(flashcardMerge).toContain("export function mergeFlashcards(existing, generated)");
    expect(flashcardMerge).toContain("const merged = [...preserved]");
  });
});
