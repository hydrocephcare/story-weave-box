export interface TopicIntentAnswer {
  topic: string | null;
  notMedical: boolean;
  answer: string;
}

/** Read the explicit first-line control label returned by the search AI. */
export function parseTopicIntentAnswer(value: string): TopicIntentAnswer {
  const text = String(value ?? "").trim();
  const firstLine = text.split(/\\r?\\n/, 1)[0] ?? "";
  const notMedical = /^NOT_MEDICAL\\s*:/i.test(firstLine);
  const topic = firstLine.match(/^TOPIC\\s*:\\s*(.+)$/i)?.[1]?.trim() || null;
  const answer = text.replace(/^(?:TOPIC\\s*:[^\\r\\n]*|NOT_MEDICAL\\s*:)\\s*/i, "").trim();
  return { topic, notMedical, answer };
}
