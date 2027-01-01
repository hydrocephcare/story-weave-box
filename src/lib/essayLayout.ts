/** A model answer as an examiner reads it: parts with their marks, each made of short points. Most answers arrive as one long run of text. */
export interface EssayPart { h: string; marks: number | null; points: string[]; /** a list or table that is already laid out */ raw?: string }

const MARKS = /[([:]?\s*(\d{1,2})\s*(?:marks?|mks?)\s*[)\]]?/i;
const SHORT = /(?:\b(?:e\.g|i\.e|vs|approx|Dr|Mr|Mrs|Prof|Fig|No|etc|cf|sp|spp|St)|\b[A-Z])\.$/;
/** Sentences, without cutting "P. falciparum" or "e.g." in two. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const piece of text.replace(/\s+/g, " ").trim().split(/(?<=[.!?][)\]"’]?)\s+(?=[A-Z0-9"“(])/)) {
    if (out.length && SHORT.test(out[out.length - 1])) out[out.length - 1] += ` ${piece}`; else if (piece) out.push(piece);
  }
  return out;
}
const START = String.raw`(^|[.!?][)\]]?\s+|\n\s*)(?:(?:\d{1,2}|[a-eA-E]|[ivx]{1,4})[.)]\s+)?`;
const BOLD = new RegExp(`${START}\\*\\*([^*\\n]{3,110}?)\\*\\*\\s*(?:[([]\\s*\\d{1,2}\\s*(?:marks?|mks?)\\s*[)\\]])?\\s*[:.]?(?=\\s|$)`, "g");
const MARKED = new RegExp(`${START}([A-Z][^.:!?\\n*]{2,90}?\\s*[([]\\s*\\d{1,2}\\s*(?:marks?|mks?)\\s*[)\\]])\\s*[:.]?\\s+`, "g");
const COLON_MARKS = new RegExp(`${START}([A-Z][^.:!?\\n*]{2,80}:\\s*\\d{1,2}\\s*(?:marks?|mks?))[.:]?\\s+`, "g");
const PLAIN = new RegExp(`${START}([A-Z][^.:!?\\n*()]{2,64}):\\s+(?=[A-Z0-9-])`, "g");

export function essayParts(answer: string): EssayPart[] {
  const text = String(answer ?? "").replace(/\r/g, "").replace(/^#{1,5}\s+(.+)$/gm, "**$1**").replace(/\*\*\s*:/g, ":**").trim();
  if (!text) return [];
  const cuts: { from: number; to: number; h: string }[] = [];
  const free = (from: number, to: number) => cuts.every((c) => to <= c.from || from >= c.to);
  for (const [re, plain] of [[BOLD, false], [MARKED, false], [COLON_MARKS, false], [PLAIN, true]] as const) {
    if (plain && cuts.length >= 2) break; // the writer's own headings are enough
    const found = [...text.matchAll(re)].map((m) => ({ from: m.index! + m[1].length, to: m.index! + m[0].length, h: m[2] })).filter((c) => free(c.from, c.to) && (!plain || c.h.split(/\s+/).length <= 7));
    // a bold word that only begins a sentence is stress, not a heading
    const real = re === BOLD ? found.filter((c) => MARKS.test(c.h) || /[:.]\s*$/.test(text.slice(c.from, c.to)) || /^\s*(?:[A-Z0-9•*-]|$)/.test(text.slice(c.to))) : found;
    if (!plain || real.length >= 2) cuts.push(...real);
  }
  cuts.sort((a, b) => a.from - b.from);
  const parts: EssayPart[] = [];
  const add = (h: string, body: string) => {
    const marks = h.match(MARKS), name = h.replace(MARKS, "").replace(/[\s:.,(–-]+$/, "").replace(/^\d{1,2}[.)]\s+/, "").trim(), rest = body.trim();
    if (!name && !rest) return;
    const raw = /^\s*\|/m.test(rest) ? rest : undefined;
    const lines = rest.split(/\n+/).map((l) => l.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s+/, "").trim()).filter(Boolean);
    parts.push({ h: name, marks: marks ? Number(marks[1]) : null, points: raw ? [] : lines.flatMap(sentences), ...(raw ? { raw } : {}) });
  };
  if (!cuts.length || cuts[0].from > 0) add("", text.slice(0, cuts[0]?.from ?? text.length));
  cuts.forEach((c, i) => add(c.h, text.slice(c.to, cuts[i + 1]?.from ?? text.length)));
  return parts;
}
