export type AssessmentKind =
  | "CAT"
  | "End-semester exam"
  | "Timed exam"
  | "Past paper"
  | "MCQ paper"
  | "MCQ bank"
  | "SAQ"
  | "LAQ"
  | "Written practice";

export type AssessmentSource = "article" | "mcq" | "essay" | "full-paper";

/** Classifies an assessment without turning every exam-labelled MCQ set into a timed exam. */
export function classifyAssessmentKind(
  title: string,
  examType = "",
  contentType = "",
  contentKind = "",
  source: AssessmentSource,
): AssessmentKind {
  const text = `${title} ${examType} ${contentType} ${contentKind}`.toLowerCase().replace(/[_-]+/g, " ");
  if (/\\bcat\\b|continuous assessment/.test(text)) return "CAT";
  if (/end of (?:the )?(?:\\d+(?:st|nd|rd|th) )?semester|end semester/.test(text)) return "End-semester exam";
  if (/weekly exam|timed exam|spot exam/.test(text)) return "Timed exam";
  if (/mcq paper|multiple choice paper/.test(text)) return "MCQ paper";
  if (/\\blaq\\b|long answer/.test(text)) return "LAQ";
  if (/\\bsaq\\b|short answer/.test(text)) return "SAQ";
  if (/past paper|main exam|main examination|supplementary exam|final examination/.test(text)) return "Past paper";
  if (source === "mcq") return "MCQ bank";
  if (source === "full-paper") return "Past paper";
  if (/\\bexam(?:ination)?\\b|assessment/.test(text)) return "Timed exam";
  return "Written practice";
}
