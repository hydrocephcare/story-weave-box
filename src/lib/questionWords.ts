// A typed question without its small words: "What is malaria?" is about "malaria". The small words are never looked for, so they can never hide an answer.
const SMALL = new Set("a an the is are was do does did can could should would will i you my your me we it its what why how when who which where of in on at to for from and or if with about have has get there tell please".split(" "));
const ALSO = new Set("s whats meaning mean means definition define explain know much many long people someone something causes cause caused symptoms symptom signs sign treatment treat treated cure".split(" "));
const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['\u2019]s\b/g, "").replace(/['\u2019]/g, "");
const split = (t: string) => plain(t).split(/[^a-z0-9]+/).filter(Boolean);
/** The words to look for. A question made of small words only is looked for as it stands. */
export function contentWords(typed: string) { const all = split(typed), kept = all.filter((w) => w.length > 1 && !SMALL.has(w)); return kept.length ? kept : all; }
/** The same without words such as "symptoms" and "cause", which name a part of an answer and not its subject. */
export function subjectWords(typed: string) { const w = contentWords(typed), kept = w.filter((x) => !ALSO.has(x)); return kept.length ? kept : w; }
/** What is kept of a typed question: the subject in at most five words, letters only. Nothing personal and no sentence. */
export const wordsToKeep = (typed: string) => { const w = typed.toLowerCase().split(/[^\p{L}'-]+/u).filter((x) => x.length > 1 && !SMALL.has(x)); const t = w.join(" "); return w.length && w.length <= 5 && t.length >= 3 && t.length <= 50 ? t : ""; };

/** Is this word in the text? Short words must stand alone ("tb" is not in "football"), longer ones may be the start of a word, with or without the plural s. */
export function hasWord(text: string, word: string) {
  const w = word.length > 4 && word.endsWith("s") && !/(ss|us|is)$/.test(word) ? word.slice(0, -1) : word;
  return new RegExp(`\\b${w}${w.length < 4 ? "s?\\b" : ""}`).test(text);
}
type Answer = { title: string; meta_description?: string | null; info: { about?: string } };
/** The answers about what was typed, those that say it in the question itself first. */
export function matching<T extends Answer>(list: T[], typed: string): T[] {
  if (!typed.trim()) return list;
  const find = (words: string[]) => list.map((n) => { const q = plain(n.title), all = `${q} ${plain(`${n.meta_description ?? ""} ${n.info.about ?? ""}`)}`; return { n, all, hits: words.filter((w) => hasWord(q, w)).length }; }).filter((x) => words.every((w) => hasWord(x.all, w))).sort((a, b) => b.hits - a.hits).map((x) => x.n);
  const words = contentWords(typed), subject = subjectWords(typed), exact = find(words);
  return exact.length || subject.length === words.length ? exact : find(subject);
}
