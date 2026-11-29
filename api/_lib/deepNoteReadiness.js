/** Shared server-side gate for independently checked deep clinical notes. */
export function deepNoteReady(deep, now = new Date()) {
  if (!deep || typeof deep !== "object" || Array.isArray(deep)) return false;
  const text = JSON.stringify(deep);
  const datePattern = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
  const checked = String(deep.checked || "");
  return datePattern.test(checked)
    && checked === now.toISOString().slice(0, 10)
    && deep.reviewStatus === "passed"
    && Boolean(String(deep.reviewModel || "").trim())
    && datePattern.test(String(deep.reviewedAt || ""))
    && Array.isArray(deep.sections) && deep.sections.length >= 7 && deep.sections.length <= 14
    && Array.isArray(deep.vivas) && deep.vivas.length >= 12 && deep.vivas.length <= 20
    && Array.isArray(deep.mcqs) && deep.mcqs.length >= 6 && deep.mcqs.length <= 10
    && Array.isArray(deep.cases) && deep.cases.length >= 2 && deep.cases.length <= 3
    && Array.isArray(deep.facts) && deep.facts.length >= 6 && deep.facts.length <= 12
    && Array.isArray(deep.mistakes) && deep.mistakes.length >= 5 && deep.mistakes.length <= 10
    && Array.isArray(deep.exam) && deep.exam.length >= 12 && deep.exam.length <= 14
    && text.length <= 90000
    && !/(https?:|www\.|<[a-z/!]|javascript:|onerror\s*=|data:text)/i.test(text);
}
