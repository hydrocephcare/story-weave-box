import { describe, expect, it } from "vitest";
import { mergeFlashcards } from "../../api/_lib/flashcardMerge.js";

describe("append-only flashcard merging", () => {
  it("preserves every existing card and appends only new cards", () => {
    const existing = [
      { question: "Define shock", answer: "Acute circulatory failure." },
      { question: "List causes", answer: "Hypovolaemia and sepsis." },
    ];
    const generated = [
      { question: "Define shock", answer: "Acute circulatory failure." },
      { question: "Explain lactate", answer: "A marker of tissue hypoperfusion." },
    ];
    const merged = mergeFlashcards(existing, generated);
    expect(merged).toHaveLength(3);
    expect(merged.slice(0, 2)).toEqual(existing);
    expect(merged[2]).toEqual(generated[1]);
  });

  it("keeps historical existing duplicates rather than deleting any stored card", () => {
    const duplicate = { front: "What is AKI?", back: "Acute kidney injury." };
    const merged = mergeFlashcards([duplicate, duplicate], []);
    expect(merged).toEqual([duplicate, duplicate]);
  });

  it("normalises front/back and question/answer fields when detecting new duplicates", () => {
    const merged = mergeFlashcards(
      [{ front: "  Acute   kidney injury ", back: "Sudden loss of renal function." }],
      [{ question: "Acute kidney injury", answer: "Sudden loss of renal function." }],
    );
    expect(merged).toHaveLength(1);
  });
});
