export type SaqItem = { n: string; stem: string; answer: string };

export function parseSaq(content: string): { intro: string; items: SaqItem[] } | null {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const questionHeading = /^#{1,6}\s+(?:(?:Short\s+Answer|Long\s+Answer|Essay)\s+Question|Question|SAQ|LAQ)\s+(\d+)\s*(?:[:：.．—–-]\s*(.+?))?\s*$/i;
  const answerHeading = /^(?:#{1,6}\s*)?(?:\*{1,2}|__)?(?:Model answer|Suggested answer|Answer|Marking scheme)(?:\*{1,2}|__)?\s*(?:[—-]\s*.+)?\s*[:：]?\s*$/i;
  const answerLabel = /^(?:#{1,6}\s*)?(?:\*{1,2}|__)?(?:Model answer|Suggested answer|Answer|Marking scheme)(?:\*{1,2}|__)?\s*[:：]?\s*/i;
  const paperHeadings = lines.map((line, index) => {
    const match = line.trim().match(questionHeading);
    return match ? { index, n: match[1], title: (match[2] || "").trim() } : null;
  }).filter(Boolean) as { index: number; n: string; title: string }[];

  // Structured Markdown and HTML-converted papers use headings such as
  // "## Question N", "## SAQ N", or "## Long Answer Question N", followed
  // by a question and model-answer section. Keep each complete item together.
  if (paperHeadings.length >= 3) {
    const items: SaqItem[] = paperHeadings.map((heading, position) => {
      const end = paperHeadings[position + 1]?.index ?? lines.length;
      const block = lines.slice(heading.index + 1, end);
      const answerAt = block.findIndex((line) => answerHeading.test(line.trim()));
      if (answerAt < 0) return null;
      const questionLines = block.slice(0, answerAt).filter((line) =>
        !/^\s*(?:\*{1,2})?Question(?:\*{1,2})?\s*:?\s*$/i.test(line.trim())
      );
      const answerLines = block.slice(answerAt + 1);
      return {
        n: heading.n,
        stem: [heading.title ? `**${heading.title}**` : "", questionLines.join("\n").trim()].filter(Boolean).join("\n\n"),
        answer: answerLines.join("\n").trim(),
      };
    }).filter((item): item is SaqItem => Boolean(item && item.answer));
    if (items.length >= 1) return { intro: lines.slice(0, paperHeadings[0].index).join("\n").trim(), items };
  }

  // Backwards-compatible format: "**N. question**" followed by an explicit
  // model-answer label. Keep older study papers working as before.
  const items: SaqItem[] = [];
  const intro: string[] = [];
  let cur: SaqItem | null = null;
  for (const line of lines) {
    const match = line.match(/^\*\*(\d+)\.\s+(.+?)\*\*\s*$/);
    if (match) { cur = { n: match[1], stem: match[2].trim(), answer: "" }; items.push(cur); continue; }
    if (cur) cur.answer += `${line}\n`; else intro.push(line);
  }
  const answered = items.filter((item) => answerLabel.test(item.answer.trim().split("\n")[0] || "")).length;
  if (items.length < 3 || answered < 3) return null;
  for (const item of items) {
    item.answer = item.answer.trim().replace(answerLabel, "").trim();
  }
  return { intro: intro.join("\n").trim(), items };
}
