import { loadTopicIndex, resolveTopicSlug, slugFromName } from "@/lib/topics";
import { topicPeek, type TopicRevisionContext } from "@/lib/topicPeek";

const normalise = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const phraseIn = (text: string, phrase: string) => (" " + text + " ").includes(" " + phrase + " ");

/**
 * Resolve the concept actually examined by an MCQ. The stem and rationale carry
 * more weight than the department label; options are supporting evidence, not
 * a substitute for reading the clinical question.
 */
export async function openTopicRevisionForMcq(context: TopicRevisionContext & { question: string }) {
  const index = await loadTopicIndex().catch(() => []);
  const questionText = normalise(context.question);
  const answerText = normalise(context.correctAnswer || "");
  const explanationText = normalise(context.explanation || "");
  const options = (context.options || []).map(normalise).filter(Boolean);

  const matches = index
    .flatMap((item) => [item.n, ...(item.a ?? [])].map((label) => ({ item, label: normalise(label) })))
    .filter(({ label }) => label.length >= 5)
    .map((entry) => {
      const { label, item } = entry;
      const inStem = phraseIn(questionText, label);
      const inAnswer = phraseIn(answerText, label);
      const inExplanation = phraseIn(explanationText, label);
      const optionHits = options.filter((option) => phraseIn(option, label)).length;
      const score = (inStem ? 8 : 0) + (inExplanation ? 7 : 0) + (inAnswer ? 6 : 0) + Math.min(optionHits, 3) * 2;
      const specificity = label.split(" ").length * 0.2 + Math.min(label.length, 50) / 100;
      return { ...entry, score, rank: score + specificity, inStem, inAnswer, inExplanation, optionHits };
    })
    .filter((entry) => entry.score >= 6)
    .sort((a, b) => b.rank - a.rank || Number(b.item.d) - Number(a.item.d) || Number(b.item.ai) - Number(a.item.ai));

  // Open the strongest local match immediately so the student is not left waiting.
  // Ompath AI then reads the complete stem and every option to refine the topic to
  // the actual learning objective (which may be narrower than the diagnosis named).
  let slug = matches[0]?.item.s ?? null;
  if (!slug) {
    const fallback = context.correctAnswer || context.category || "Clinical medicine";
    slug = await resolveTopicSlug(fallback).catch(() => null) ?? slugFromName(fallback);
  }
  if (slug) topicPeek.openRevision(slug, context);

  try {
    const { askOmpathAi } = await import("@/lib/topicWriter");
    const prompt = [
      "You are mapping a medical-school single-best-answer MCQ to the exact topic page that should open for revision.",
      "Identify the primary clinical or scientific learning objective tested by the whole question. Read the stem and EVERY answer option together.",
      "Do not choose a topic merely because it appears as a distractor. Do not return a broad department, course, or system when a specific mechanism, diagnosis, investigation, complication, drug action, or clinical distinction is tested.",
      "Return ONLY the canonical topic name, 2 to 6 words. No explanation, prefix, punctuation, or markdown.",
      `Department/context (weak supporting signal only): ${context.category || "Medical education"}`,
      `Question stem: ${context.question}`,
      `Answer choices:\n${options.length ? options.map((option, i) => String.fromCharCode(65 + i) + ". " + option).join("\n") : "Not supplied"}`,
      `Correct answer: ${context.correctAnswer || "Not supplied"}`,
      `Existing explanation: ${context.explanation || "Not supplied"}`,
    ].join("\n");
    const answer = await askOmpathAi(prompt, "", context.category || "", "");
    const candidate = answer.replace(/[`*_#]/g, "").split(/[\n.!?]/)[0].trim().replace(/^["']|["']$/g, "").slice(0, 80);
    if (candidate) {
      const resolved = await resolveTopicSlug(candidate).catch(() => null);
      if (resolved && resolved !== slug) {
        slug = resolved;
        topicPeek.openRevision(slug, context);
      } else if (!slug) {
        slug = resolved ?? slugFromName(candidate);
        topicPeek.openRevision(slug, context);
      }
    }
  } catch { /* keep the immediate evidence-based match if the AI refinement is unavailable */ }
  if (slug && !matches.length) topicPeek.openRevision(slug, context);
}
