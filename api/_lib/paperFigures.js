// Finds which scanned page a figure-based question sits on. The page scans are stored as images only,
// so the page is estimated from where the question number appears in the paper's text.
const FIGURE = /\b(below|shown|shows? in|pictured|picture|photograph|figure|image|illustrated|diagram|slide|arrow)\b/i;
export const needsFigure = (text) => FIGURE.test(String(text || ""));
export const normQuestion = (text) => String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function estimateFigures(content, mcqs, pageCount) {
  const text = String(content || ""), pages = Math.max(0, Number(pageCount) || 0);
  if (!text || !pages || !Array.isArray(mcqs)) return [];
  const out = [];
  let from = 0;
  for (const item of mcqs) {
    const n = Number(item?.n);
    if (!Number.isInteger(n) || n < 1) continue;
    const re = new RegExp(`(?:^|\\n)\\s*${n}\\s*[.)]\\s`, "g");
    re.lastIndex = from;
    const m = re.exec(text);
    if (!m) continue;
    from = m.index;
    if (!needsFigure(item.q)) continue;
    out.push({ q: normQuestion(item.q), page: Math.min(pages, Math.floor((m.index / text.length) * pages) + 1) });
  }
  return out;
}
