export type ResourceKind = "Study note" | "MCQ bank" | "CAT" | "Timed exam" | "Past paper" | "Essay / SAQ" | "Flashcards" | "Clinical case" | "Student story" | "OSCE";

/** Infer the correct library label from a resource's own title and metadata. */
export function kindFrom(title: string, examType?: string | null, contentType?: string | null): ResourceKind {
  const text = `${title} ${examType || ""} ${contentType || ""}`.toLowerCase().replace(/[_-]+/g, " ");
  if (/\bosce\b|clinical station/.test(text)) return "OSCE";
  if (/\bcat\b|continuous assessment/.test(text)) return "CAT";
  if (/past paper|main examination|end[- ]of[- ](year|semester)|supplementary exam/.test(text)) return "Past paper";
  if (/weekly exam|timed exam|spot exam/.test(text)) return "Timed exam";
  if (/\bmcqs?\b|multiple choice|question bank/.test(text)) return "MCQ bank";
  if (/\bsaqs?\b|\blaqs?\b|short answer|long answer|\bessay\b/.test(text)) return "Essay / SAQ";
  if (/flashcards?|spaced repetition/.test(text)) return "Flashcards";
  if (/clinical case|case study/.test(text)) return "Clinical case";
  if (/student story|student experience/.test(text)) return "Student story";
  return "Study note";
}
