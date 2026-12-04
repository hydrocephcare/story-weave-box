import { loadTopicIndex, resolveTopicSlug, slugFromName } from "@/lib/topics";
import { topicPeek, type TopicRevisionContext } from "@/lib/topicPeek";
import { MUST_KNOWS } from "@/data/mustKnows";

const normalise = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const phraseIn = (text: string, phrase: string) => (" " + text + " ").includes(" " + phrase + " ");
const STOP_WORDS = new Set(["about","after","again","among","also","and","are","been","being","before","between","both","can","could","does","from","have","having","into","more","most","not","only","other","over","should","some","such","than","that","their","them","then","there","these","they","this","those","through","under","very","what","when","where","which","while","with","would","your"]);
const terms = (value: string) => new Set(normalise(value).split(" ").filter((word) => word.length > 2 && !STOP_WORDS.has(word)));
export async function matchCurriculumEvidence(context: TopicRevisionContext) {
  const questionTerms = terms([context.question, context.correctAnswer, context.explanation, ...(context.options ?? [])].filter(Boolean).join(" "));
  if (questionTerms.size < 2) return null;
  const hits = MUST_KNOWS.flatMap((unit) => unit.sections.flatMap((section) => section.items.map((entry) => {
    const fact = Array.isArray(entry) ? entry[0] : entry;
    const tag = Array.isArray(entry) ? entry[1] : section.title;
    const factTerms = [...terms(fact)];
    const overlap = factTerms.filter((word) => questionTerms.has(word));
    const factText = normalise(fact);
    const stemText = normalise(context.question ?? "");
    const exactPhrase = stemText.includes(factText.slice(0, 28));
    const clinicalPhraseHits = ["fast breathing", "respiratory rate", "chest indrawing", "developmental regression", "head circumference", "gross motor", "fine motor", "speech delay", "family-centred", "strengths first"]
      .filter((phrase) => stemText.includes(phrase) && factText.includes(phrase)).length;
    const explicitTopicTag = Array.isArray(entry);
    return { unit, fact, tag, score: overlap.length + (exactPhrase ? 3 : 0) + clinicalPhraseHits * 5 + (explicitTopicTag ? 2 : 0), overlap };
  }))).filter((hit) => hit.score >= 2 && hit.overlap.length >= 2)
    .sort((a, b) => b.score - a.score || b.fact.length - a.fact.length);
  const best = hits[0];
  if (best) return { unit: best.unit.name, fact: best.fact, tag: best.tag };

  // The site also has course-outline topics beyond the Year 4 Must-Knows.
  // Use those as the next evidence layer so the mapper is not limited to one year.
  const { COURSE_OUTLINES } = await import("@/data/courseOutlines");
  const outlineHits = COURSE_OUTLINES.flatMap((outline) => outline.sections.flatMap((section) => section.items.map((item) => {
    const source = [item.title, item.detail ?? "", section.title, outline.title].join(" ");
    const sourceTerms = [...terms(source)];
    const overlap = sourceTerms.filter((word) => questionTerms.has(word));
    const exactTitle = normalise(context.question ?? "").includes(normalise(item.title).slice(0, 24));
    return { outline, item, overlap, score: overlap.length + (exactTitle ? 4 : 0), source };
  }))).filter((hit) => hit.overlap.length >= 2 && hit.score >= 2)
    .sort((a, b) => b.score - a.score || b.item.title.length - a.item.title.length);
  const outlineBest = outlineHits[0];
  return outlineBest ? {
    unit: `Year ${outlineBest.outline.year} · ${outlineBest.outline.department}`,
    fact: [outlineBest.item.title, outlineBest.item.detail].filter(Boolean).join(" — "),
    tag: outlineBest.item.title,
  } : null;
}

/**
 * Resolve the concept actually examined by an MCQ. The stem and rationale carry
 * more weight than the department label; options are supporting evidence, not
 * a substitute for reading the clinical question.
 */
export async function openTopicRevisionForMcq(context: TopicRevisionContext & { question: string }) {
  const index = await loadTopicIndex().catch(() => []);
  const parentLabel = normalise(context.parentTopic || "");
  const parentMatch = parentLabel ? index.find((item) => [item.n, ...(item.a ?? []), item.s.replace(/-/g, " ")].some((label) => normalise(label) === parentLabel)) : null;
  const curriculum = await matchCurriculumEvidence(context);
  const enrichedContext: TopicRevisionContext = { ...context, ...(curriculum ? { curriculumUnit: curriculum.unit, curriculumFact: curriculum.fact, curriculumTopic: curriculum.tag } : {}) };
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
  const curriculumTag = normalise(curriculum?.tag ?? "");
  const curriculumTopic = curriculumTag ? index.find((item) => [item.n, ...(item.a ?? [])].some((label) => normalise(label) === curriculumTag)) : null;
  // When an MCQ comes from a named topic bank, keep that parent topic as the page.
  // The answer choice is only a tested sub-concept and must never replace the parent.
  let slug = parentMatch?.s ?? (context.parentTopic ? slugFromName(context.parentTopic) : null) ?? matches[0]?.item.s ?? curriculumTopic?.s ?? null;
  if (!slug) {
    const fallback = context.correctAnswer || context.category || "Clinical medicine";
    slug = await resolveTopicSlug(fallback).catch(() => null) ?? slugFromName(fallback);
  }
  const openedContext: TopicRevisionContext = { ...enrichedContext, ...(parentMatch ? { parentTopic: parentMatch.n } : {}) };
  if (slug) topicPeek.openRevision(slug, openedContext);

  // Open the revision immediately. Refine the tested subtopic in the background so the button does not spin while AI thinks.
  void (async () => {
    try {
      const { askOmpathAi } = await import("@/lib/topicWriter");
      const prompt = [
        "You are mapping a medical-school single-best-answer MCQ to the exact topic page that should open for revision.",
        "Identify the primary clinical or scientific learning objective tested by the whole question. Read the stem and EVERY answer option together.",
        "Do not choose a topic merely because it appears as a distractor. Do not return a broad department, course, or system when a specific mechanism, diagnosis, investigation, complication, drug action, or clinical distinction is tested.",
        "Use supplied curriculum evidence to identify the correct academic unit and syllabus context, but still choose the precise medical concept being examined. A unit is not itself the topic page.",
        ...(curriculum ? [`Matched curriculum unit: ${curriculum.unit}`, `Relevant curriculum must-know: ${curriculum.fact}`, `Curriculum topic tag: ${curriculum.tag}`] : ["No exact must-know curriculum anchor was found; infer the unit from the full clinical content and site evidence."]),
        context.parentTopic ? `Main parent topic (keep this as the revision page): ${parentMatch?.n ?? context.parentTopic}. Return only the narrower tested subtopic phrase, not the parent title; it will be taught as a subsection within the parent.` : "No source parent topic was supplied; resolve the most appropriate canonical topic page.",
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
        if (resolved && topicPeek.isRevisionCurrent(openedContext)) {
          if (context.parentTopic) {
            // The MCQ's narrower learning objective belongs inside its source topic.
            topicPeek.openRevision(slug!, { ...openedContext, parentTopic: parentMatch?.n ?? context.parentTopic, testedSubtopic: candidate });
          } else if (resolved !== slug) {
            slug = resolved;
            topicPeek.openRevision(slug, { ...openedContext, testedSubtopic: candidate });
          }
        }
      }
    } catch { /* keep the immediate evidence-based match if AI refinement is unavailable */ }
  })();
}
