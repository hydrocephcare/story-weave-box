function cardText(value) {
  return String(value ?? "").normalize("NFKC").replace(/<[^>]*>/g, " ").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 600);
}

function flashcardKey(card) {
  if (!card || typeof card !== "object") return String(card);
  const question = cardText(card.question ?? card.front ?? card.q);
  const answer = cardText(card.answer ?? card.back ?? card.a);
  return question || answer ? question + "::" + answer : JSON.stringify(card);
}

/** Append new reviewed cards without removing any existing stored card. */
export function mergeFlashcards(existing, generated) {
  const preserved = Array.isArray(existing) ? existing : [];
  const incoming = Array.isArray(generated) ? generated : [];
  const seen = new Set(preserved.map(flashcardKey));
  const merged = [...preserved];
  for (const card of incoming) {
    const key = flashcardKey(card);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(card);
  }
  return merged;
}
