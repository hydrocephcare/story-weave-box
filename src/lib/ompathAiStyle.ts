import { getHealthCourse } from "@/lib/courseTrack";
import { HEALTH_COURSES } from "@/lib/courses.js";
// A short note added to the model request to shape teaching for the student's level and intent.
export function isConfusionFollowUp(text: string): boolean {
  return /\b(?:i\s+)?(?:do\s+not|don't|dont|am\s+not|not)\s+(?:understand\w*|undertand\w*|get\s+it|follow)\b|\b(?:still\s+)?(?:confused|lost|not\s+clear|doesn't\s+make\s+sense|doesnt\s+make\s+sense)\b|\bexplain\s+(?:it\s+)?again\b/i.test(text);
}

export function answerStyle(text: string, year: number | null, student = ""): string {
  const hints: string[] = [];
  const course = HEALTH_COURSES.find((c) => c.slug === getHealthCourse())?.name ?? "medicine (MBChB)";
  if (year) hints.push(`The student is in Year ${year} of ${course}: pitch the depth for that year.`);
  else if (getHealthCourse()) hints.push(`The student studies ${course}: use examples and tasks from that work.`);
  if (isConfusionFollowUp(text)) {
    hints.push("The student says the previous explanation did not make sense. Treat this as a request to reteach the SAME topic, using conversation history to identify the exact point of confusion. Do not repeat or lightly reword the previous answer. Start again from the prerequisite idea in everyday language; define every technical term before using it; use one simple concrete analogy; explain only one causal step at a time; keep the answer short and check understanding with one very simple question. Do not jump ahead to investigations, management or complications until the core idea is understood.");
  } else if (/\b(?:exam question|examiner wants|correct answer:|options:)\b/i.test(text)) {
    hints.push("This is an exam-question teaching request. Start from the absolute basics: translate the stem into plain English, define the key condition and unfamiliar terms, explain normal physiology first, then show what goes wrong step by step. Only then identify what the examiner is testing, give the correct option and briefly explain why the alternatives are wrong. Never assume the student already understands the terminology.");
  }
  if (/\b(compare|comparison|difference between|differences between|differentiate|distinguish|vs\.?|versus)\b/i.test(text)) hints.push("Give a compact markdown comparison table first, then 3 bullets on telling them apart in an exam.");
  else if (/\b(summar(y|ise|ize)|short notes|revision notes|high[- ]yield)\b/i.test(text)) hints.push("Write a one-page revision summary: 4-6 key points as bullets, then short sections with bullets and a table if useful.");
  else if (/\b(mnemonic|how (do|can) i remember)\b/i.test(text)) hints.push("Give one short memorable mnemonic and what each letter stands for.");
  else if (/\b(explain|what is|what are|why|how does|how do)\b/i.test(text) && !isConfusionFollowUp(text)) hints.push("Use short paragraphs and bullets, bold the key terms, end with one exam tip.");
  hints.push("Be accurate: if the site's notes do not cover it or you are unsure, say so plainly instead of guessing.");
  if (text.trim().length > 12 && !isConfusionFollowUp(text) && !/^(hi|hello|thanks)/i.test(text.trim())) hints.push("End with one short 'Check yourself:' question on the main point.");
  if (student) hints.push(student);
  return hints.length ? `${text}\n\n(${hints.join(" ")})` : text;
}
