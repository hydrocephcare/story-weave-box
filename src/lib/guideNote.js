// A note that ends with its own "Practice questions" is shown like a topic page: the text first, then the questions as tappable cards.
// Plain JavaScript: the note page, the daily writer and the tests all use this one file.
const bare = (t) => String(t ?? "").replace(/\*\*/g, "").replace(/[\u2010\u2011]/g, "-").replace(/\s+/g, " ").trim();
const PRACTICE = /^##\s+(?:\d+[.)]\s*)?(?:practice|self[- ]assessment|revision|exam(?:ination)?[- ]style|sample|test)\b.*\bquestions?\b.*$|^##\s+(?:\d+[.)]\s*)?(?:self[- ]assessment|test yourself)\s*$/i;
// Sentences about the page itself teach nothing and make every guide sound the same.
const ABOUT_PAGE = /\b(?:this|the) (?:revision |clinical |study )*(?:guide|resource|article)\b(?! (?:wire|line))|^\W*end of guide|\bnot a substitute for\b|\bgood luck with your\b|\buse this (?:guide|material)\b/i;
const sentences = (line) => line.split(/(?<=[.!?][*_”")]{0,3})\s+(?=[*_“"(]{0,3}[A-Z])/);

/** Removes talk about the guide, section numbers, and rules between sections. Tables, lists and pictures are kept as they are. */
export function plainGuide(content) {
  const lines = String(content ?? "").replace(/\r/g, "").split("\n").map((l) => {
    if (/^\s*-{3,}\s*$/.test(l)) return "";
    if (/^#{2,4}\s/.test(l)) return l.replace(/^(#{2,4}\s+)\d+(?:\.\d+)*[.)]?\s+/, "$1").replace(/^(#{2,4}\s+)introduction\s*[–—:-]\s*.*$/i, "$1Overview");
    if (/^\s*(?:\||[-*+]\s|\d+[.)]\s|!\[)/.test(l) || !ABOUT_PAGE.test(l)) return l;
    const kept = sentences(l).filter((s) => !ABOUT_PAGE.test(s)).join(" ").trim();
    return /[A-Za-z]{3}/.test(kept) ? kept : "";
  });
  // a heading left with nothing under it goes too
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const level = lines[i].match(/^(#{2,4})\s/)?.[1].length;
    if (level) { let j = i + 1; while (j < lines.length && !lines[j].trim()) j++; const next = lines[j]?.match(/^(#{2,4})\s/)?.[1].length; if (j >= lines.length || (next && next <= level)) continue; }
    out.push(lines[i]);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

const OPTION = /^\s*(?:[-*]\s+)?\(?([A-F]|[1-6])[.)]\s+(.+?)\s*$/;
/** One "### Question 3" block: a choice question when it has options and a clear answer, otherwise a written one. */
function readQuestion(block) {
  const at = block.search(/^\W*(?:correct |model )?answer\W*:/im);
  if (at < 0) return null;
  const [answerPart, ...why] = block.slice(at).split(/^\W*(?:explanation|rationale)\W*:\W*/im);
  const answer = bare(answerPart.replace(/^\W*(?:correct |model )?answer\W*:\**/i, "")), explanation = bare(why.join(" ").replace(/^\s*-{3,}\s*$/gm, ""));
  const stem = [], options = [], marks = [];
  for (const line of block.slice(0, at).split("\n")) {
    const o = line.match(OPTION);
    if (o) { marks.push(o[1].toUpperCase()); options.push(bare(o[2])); } else if (options.length && line.trim()) return null; else stem.push(line);
  }
  const q = bare(stem.join(" "));
  if (q.length < 12 || !answer) return null;
  const pick = answer.match(/^\(?([A-F]|[1-6])(?:[.)]\s*|\s*$)(.*)$/i);
  if (options.length >= 3) {
    const plain = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
    let a = pick ? marks.indexOf(pick[1].toUpperCase()) : -1;
    if (a < 0) a = options.findIndex((o) => plain(o) === plain(answer));
    return a < 0 ? null : { mcq: { q, o: options, a, e: explanation } };
  }
  // the writer forgot the options but kept the letter: the answer itself is still right
  const text = pick && /^[A-F]$/i.test(pick[1]) && pick[2] ? pick[2] : answer;
  return { written: { q, a: [text.charAt(0).toUpperCase() + text.slice(1), explanation].filter(Boolean).join("\n\n"), marks: null } };
}

/**
 * @param {string} content
 * @returns {{ body: string, mcqs: { q: string, o: string[], a: number, e: string }[], written: { q: string, a: string, marks: null }[] }}
 */
export function splitPractice(content) {
  const text = String(content ?? "").replace(/\r/g, ""), none = { body: text, mcqs: [], written: [] };
  const lines = text.split("\n"), from = lines.findIndex((l) => PRACTICE.test(l));
  if (from < 0) return none;
  let to = lines.findIndex((l, i) => i > from && /^##\s/.test(l) && !/^##\s+Question\s+\d/i.test(l));
  if (to < 0) to = lines.length;
  const blocks = lines.slice(from + 1, to).join("\n").split(/^#{2,4}\s+(?:\d+[.)]\s*)?Question\s*\d+[^\n]*$/im).slice(1);
  const read = blocks.map(readQuestion);
  // nothing is moved unless every question was understood: none may be lost
  if (!read.length || read.some((r) => !r)) return none;
  return { body: [...lines.slice(0, from), ...lines.slice(to)].join("\n").replace(/\n{3,}/g, "\n\n"), mcqs: read.flatMap((r) => r.mcq ?? []), written: read.flatMap((r) => r.written ?? []) };
}
