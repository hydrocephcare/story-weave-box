import { describe, expect, it } from "vitest";
import fs from "node:fs";

const maintenance = fs.readFileSync("api/_lib/topicMaintenance.js", "utf8");
const generatedFlashcards = fs.readFileSync("api/_lib/generatedFlashcards.js", "utf8");

describe("AI-generated study resources retain their academic unit", () => {
  it("loads the source article unit before generating note-based MCQs and flashcards", () => {
    expect(maintenance).toContain("SELECT id,title,category,content,unit_id FROM public.articles");
  });

  it("links new and topped-up note MCQ banks without overwriting an existing unit", () => {
    expect(maintenance).toContain("original_notes,unit_id,updated_at");
    expect(maintenance).toContain("unit_id=COALESCE(unit_id,$5::uuid)");
    expect(maintenance).toContain("article.unit_id");
  });

  it("links new and upgraded note flashcard decks without overwriting an existing unit", () => {
    expect(maintenance).toContain("unit_id=COALESCE(unit_id,$5::uuid)");
    expect(maintenance).toContain("original_notes,unit_id,updated_at");
  });

  it("resolves generated flashcard deck unit_id from its published source article", () => {
    expect(generatedFlashcards).toContain("SELECT unit_id FROM public.articles");
    expect(generatedFlashcards).toContain("cards, unit_id");
    expect(generatedFlashcards).toContain("unit_id: existing.unit_id || unitId");
  });
});
