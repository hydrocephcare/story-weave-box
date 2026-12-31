// The full article of every condition, read from the four text files. Only the condition page loads this, so lists and study pages stay light.
import four from "./four.js";
import one from "./one.js";
import three from "./three.js";
import two from "./two.js";

const FIELD = { A: "about", C: "causes", R: "risk", W: "worse", D: "tests", T: "treat", P: "prevent", O: "outlook" };
/** id -> { about[], causes[], risk[], worse[], tests[], treat[], prevent[], outlook[], faq[{ q, a }] }. Risk and prevention are lists, the others are paragraphs. */
export const ARTICLES = Object.fromEntries([one, two, three, four].join("\n").split(/^@/m).slice(1).map((block) => {
  const [id, ...lines] = block.trim().split("\n"), a = { about: [], causes: [], risk: [], worse: [], tests: [], treat: [], prevent: [], outlook: [], faq: [] };
  for (const line of lines) {
    const key = line[0], text = line.slice(2).trim(); if (!text || line[1] !== " ") continue;
    if (key === "Q") { const at = text.indexOf("? "); a.faq.push({ q: text.slice(0, at + 1), a: text.slice(at + 2) }); }
    else if (key === "R" || key === "P") a[FIELD[key]].push(...text.split(" ; "));
    else if (FIELD[key]) a[FIELD[key]].push(text);
  }
  return [id.trim(), a];
}));
