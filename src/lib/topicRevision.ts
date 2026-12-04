import { loadTopicIndex, resolveTopicSlug, slugFromName } from "@/lib/topics";
import { topicPeek, type TopicRevisionContext } from "@/lib/topicPeek";

const normalise = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Opens the site's existing topic sheet for the best-supported clinical topic behind an MCQ. */
export async function openTopicRevisionForMcq(context: TopicRevisionContext & { question: string }) {
  const index = await loadTopicIndex().catch(() => []);
  const questionText = normalise(context.question);
  const answerText = normalise(context.correctAnswer || "");
  const explanationText = normalise(context.explanation || "");
  const haystack = [questionText, answerText, explanationText].join(" ");
  const categoryText = normalise(context.category || "");
  const matches = index
    .flatMap((item) => [item.n, ...(item.a ?? [])].map((label) => ({ item, label: normalise(label) })))
    .filter(({ label }) => label.length >= 4 && haystack.includes(label))
    .sort((a, b) => {
      const score = (x: typeof a) => (answerText.includes(x.label) ? 5 : 0) + (explanationText.includes(x.label) ? 3 : 0) + (questionText.includes(x.label) ? 1 : 0) + (categoryText && normalise(x.item.c || "").split(" ").some((w) => categoryText.includes(w)) ? 2 : 0);
      return score(b) - score(a) || b.label.length - a.label.length || Number(b.item.d) - Number(a.item.d) || Number(b.item.ai) - Number(a.item.ai);
    });
  let slug = matches[0]?.item.s ?? null;

  // If the diagnosis is not named in the stem or explanation, ask the existing Ompath AI
  // teaching service to identify the single primary topic. This is only a fallback.
  if (!slug) {
    try {
      const { askOmpathAi } = await import("@/lib/topicWriter");
      const prompt = [
        "Identify the single primary medical topic being tested by this MCQ.",
        "Return only the canonical topic name, 2 to 6 words, with no explanation or punctuation.",
        "Do not return the department name unless the question genuinely tests a whole discipline.",
        `Department/context: ${context.category || "Medical education"}`,
        `Question: ${context.question}`,
        `Correct answer: ${context.correctAnswer || "Not supplied"}`,
        `Explanation: ${context.explanation || "Not supplied"}`,
      ].join("\n");
      const answer = await askOmpathAi(prompt, "", context.category || "", "");
      const candidate = answer.replace(/[`*_#]/g, "").split(/[\n.!?]/)[0].trim().replace(/^["']|["']$/g, "").slice(0, 80);
      if (candidate) slug = await resolveTopicSlug(candidate).catch(() => null) ?? slugFromName(candidate);
    } catch { /* fall back to the correct answer or course context */ }
  }

  if (!slug) {
    const fallback = context.correctAnswer || context.category || "Clinical medicine";
    slug = await resolveTopicSlug(fallback).catch(() => null) ?? slugFromName(fallback);
  }
  if (slug) topicPeek.openRevision(slug, context);
}
