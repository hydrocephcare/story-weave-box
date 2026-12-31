import { FIRST_AID } from "@/health/firstAid.js";
import { LABS } from "@/health/labs.js";
import { MED_FACTS } from "@/health/medFacts.js";
import { MEDICINES } from "@/health/medicines.js";
import { HEALTH_PAGES } from "@/health/pages.js";
import { CONDITION_PAGES, SIGN_GROUPS, conditionPath } from "@/health/signPages.js";
import { readSigns, signOf } from "@/health/signs.js";
import { newsPath, type News } from "@/lib/news";
import { hasWord, subjectWords } from "@/lib/questionWords";

export type Hit = { to: string; name: string; kind: string; also?: string; about?: string };
const FIXED: Hit[] = [
  ...(SIGN_GROUPS as { list: { to: string; name: string }[] }[]).flatMap((g) => g.list.map((x) => ({ to: x.to, name: x.name, kind: "Symptom" }))),
  ...(CONDITION_PAGES as unknown as { name: string; slug: string; topic: string; what: string; clue: string; plan: string }[]).map((c) => ({ to: conditionPath(c), name: c.name, kind: "Condition", also: c.topic.replace(/-/g, " "), about: `${c.what} ${c.clue}` })), ...FIRST_AID.map((f) => ({ to: `/first-aid#${f.id}`, name: f.name[0], kind: "First aid" })),
  ...MEDICINES.map((m) => ({ to: `/medicines/${m.slug}`, name: m.name, kind: "Medicine", about: `Used for ${m.use[0].toLowerCase()}${m.use.slice(1)}.`, also: (MED_FACTS as Record<string, { brands: string }>)[m.slug].brands })), ...(LABS as unknown as { id: string; name: string[] }[]).map((l) => ({ to: `/lab-results?test=${l.id}`, name: l.name[0], kind: "Test result" })),
  ...HEALTH_PAGES.filter((p) => p.to !== "/health").map((p) => ({ to: p.to, name: p.name[0], kind: "Page" })),
];
/** Everything on the health site whose name has all the typed words; names that begin with them come first. */
export function findHealth(typed: string, answers: Pick<News, "title" | "slug" | "category">[] = []): Hit[] {
  const words = typed.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length || words.join("").length < 2) return [];
  const all: Hit[] = [...FIXED, ...answers.map((n) => ({ to: newsPath(n), name: n.title, kind: "Answer" }))];
  return all.filter((h) => words.every((w) => `${h.name} ${h.also ?? ""}`.toLowerCase().includes(w))).sort((a, b) => Number(b.name.toLowerCase().startsWith(words[0])) - Number(a.name.toLowerCase().startsWith(words[0]))).slice(0, 7);
}
/** One box for everything: a medicine, a test or a disease opens its page, a complaint opens the symptom search, a question opens the questions. */
export function whereTo(text: string, answers: News[] = []): { to: string; state?: { q: string } } {
  const exact = FIXED.find((h) => [h.name, ...(h.also ?? "").split(", ")].some((n) => n.toLowerCase().replace(/\s*\(.*/, "") === text.toLowerCase().trim()));
  if (exact) return { to: exact.to };
  const signs = readSigns(text).yes.filter((id: string) => !signOf[id].risk);
  if (signs.length && !/^(what|how|why|when|can|is|are|does|do|should)\b/i.test(text)) return { to: "/symptoms", state: { q: text } };
  const hit = findHealth(text, answers)[0];
  if (hit) return { to: hit.to };
  return signs.length ? { to: "/symptoms", state: { q: text } } : { to: "/questions", state: { q: text } };
}
/** The health pages that a typed question is about, the closest name first: "what is malaria" finds the page Malaria. */
export function findPages(typed: string): Hit[] {
  const words = subjectWords(typed), whole = words.join(" "); if (whole.length < 2) return [];
  const names = (h: Hit) => [h.name, ...(h.also ?? "").split(", ")].map((n) => n.toLowerCase().replace(/\s*\(.*/, ""));
  const score = (h: Hit) => { const n = names(h); return n[0] === whole ? 4 : n.includes(whole) ? 3 : n[0].startsWith(whole) ? 2 : 1; };
  const full = FIXED.filter((h) => words.every((w) => hasWord(`${h.name} ${h.also ?? ""}`.toLowerCase(), w))).map((h) => ({ h, s: score(h) })).sort((a, b) => b.s - a.s).map((x) => x.h);
  // "is ibuprofen safe": the page whose own name stands in the question
  const said = ` ${whole} `;
  return (full.length ? full : FIXED.filter((h) => names(h).some((n) => n.length > 2 && said.includes(` ${n} `)))).slice(0, 5);
}
