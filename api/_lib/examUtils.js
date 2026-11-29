export function disciplineFromCategory(category = "") {
  const value = String(category).toLowerCase();
  if (value.includes("histolog")) return "Histology";
  if (value.includes("embryolog")) return "Embryology";
  if (value.includes("anatom")) return "Gross Anatomy";
  return String(category).replace(/^Year\s+\d+\s*:\s*/i, "").trim() || "Clinical Spotters";
}

export function extractSpotItems(content, source = {}) {
  const text = String(content || "");
  const headings = [...text.matchAll(/^##\s+Q\s*(\d+)\s*:\s*/gim)];
  const found = [];
  const seen = new Set();
  for (let i = 0; i < headings.length; i++) {
    const heading = headings[i];
    const start = heading.index ?? 0;
    const end = i + 1 < headings.length ? (headings[i + 1].index ?? text.length) : text.length;
    const block = text.slice(start, end);
    const question = block.slice(heading[0].length).split(/!\[/, 1)[0].replace(/\s+/g, " ").trim();
    const image = block.match(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/i);
    const answer = block.match(/\*\*Answer:\*\*\s*([\s\S]*?)(?=\n\s*---|\n#{1,6}\s|$)/i);
    if (!question || !image || !answer) continue;
    const imageUrl = image[2].trim();
    if (seen.has(imageUrl)) continue;
    const answerText = answer[1]
      .replace(/<[^>]*>/g, " ")
      .replace(/^\s*[-*]\s*/gm, "")
      .replace(/\s+/g, " ")
      .replace(/\s*;\s*/g, "; ")
      .trim();
    if (question.length < 8 || answerText.length < 8) continue;
    seen.add(imageUrl);
    found.push({
      question,
      answer: answerText.slice(0, 1200),
      image_url: imageUrl,
      image_alt: image[1].trim().slice(0, 240),
      discipline: disciplineFromCategory(source.category),
      source_title: String(source.title || "").trim(),
      source_article_id: String(source.id || ""),
      source_category: String(source.category || ""),
      source_question_number: Number(heading[1]),
    });
  }
  return found;
}

export function isoWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return String(d.getUTCFullYear()) + "-W" + String(week).padStart(2, "0");
}

export function selectSpotItems(items, maxQuestions = 24, layout = "mixed", seed = "") {
  const unique = [];
  const seen = new Set();
  for (const item of Array.isArray(items) ? items : []) {
    const key = String(item?.image_url || "").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  const groups = new Map();
  for (const item of unique) {
    const key = item.discipline || "Clinical Spotters";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const selected = [];
  const buckets = [...groups.values()];
  while (selected.length < maxQuestions && buckets.some((bucket) => bucket.length)) {
    for (const bucket of buckets) {
      if (selected.length >= maxQuestions) break;
      const item = bucket.shift();
      if (item) selected.push(item);
    }
  }
  if (layout === "sectioned") {
    return selected.sort((a, b) => String(a.discipline).localeCompare(String(b.discipline)));
  }
  let state = 2166136261;
  for (const char of String(seed || "ompath-spot")) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  const random = () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = selected.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [selected[i], selected[j]] = [selected[j], selected[i]];
  }
  return selected;
}
