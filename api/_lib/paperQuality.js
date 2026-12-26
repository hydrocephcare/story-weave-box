// Last check on questions read from an uploaded paper: faulty ones are dropped, and answer positions are
// shuffled so the right answer is not guessable from where it sits.
const POSITIONAL = /\b(all|none|both|neither|any)\s+of\s+(the\s+)?(above|these|them)\b|\b(a|b|c|d|e)\s*(and|&|,|or)\s*(a|b|c|d|e)\b|\babove\b|\bboth\b/i;

const hash = (text) => { let h = 2166136261; for (const ch of String(text)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const norm = (text) => String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function isFaulty(q) {
  const options = Array.isArray(q?.options) ? q.options.map((o) => String(o ?? "").trim()) : [];
  if (options.length < 4 || options.length > 6 || options.some((o) => !o)) return true;
  if (new Set(options.map(norm)).size !== options.length) return true;
  if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= options.length) return true;
  return String(q.q || "").trim().length < 12;
}

export function shuffleOptions(q) {
  if (q.options.some((o) => POSITIONAL.test(o))) return q;
  let seed = hash(q.q) || 1;
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { seed = Math.imul(seed, 1103515245) + 12345 >>> 0; const j = seed % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  return { ...q, options: order.map((i) => q.options[i]), correct: order.indexOf(q.correct) };
}

export const cleanMcqs = (mcqs) => (mcqs || []).filter((q) => !isFaulty(q)).map(shuffleOptions);
