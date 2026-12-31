// What is new about a disease right now: the reports WHO published in the last 90 days and our own latest news. Pages of symptoms, conditions and topics
// show it by themselves, so a page written long ago still opens with today's situation. The server uses the same rules.
import { readOutbreaks } from "../health/outbreaks.js";

const DAYS = 90, SKIP = new Set(["disease", "fever", "infection", "virus", "syndrome", "cancer", "pain", "health", "early", "acute", "chronic", "common", "care", "body", "blood", "skin", "mouth", "heart", "kidney", "chronic kidney", "early", "stroke", "constipation", "stomach bug", "food poisoning", "severe allergic reaction", "clot"]);
/** The words by which a disease is known: "Flu (influenza)" gives flu and influenza. Words too general to say anything are left out. */
export function namesOf(name) {
  return [...new Set(String(name).toLowerCase().replace(/ of the lungs/, "").split(/[(),/]| or | and /).map((x) => x.trim().replace(/ (disease|infection)$/, "").replace(/^(dengue|typhoid|lassa) fever$/, "$1").replace(/^bird flu.*/, "bird flu")).flatMap((x) => (/ virus$/.test(x) ? [x, x.slice(0, -6)] : [x])).filter((x) => x.length > 2 && !SKIP.has(x)))];
}
const wordIn = (text, name) => new RegExp(`(?<![\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`, "i").test(text);
/** Up to three lines for a page about these diseases; without a name, the newest outbreaks of all. `news` is a list with title, slug, category, created_at and info. */
export function pickNow(names, news, outbreaks, now = Date.now()) {
  if (!names.length) return outbreaks.slice(0, 4).map((o) => ({ title: `${o.name[0]}${o.places.length ? `: ${o.places.slice(0, 2).join(", ")}` : ""}`, at: o.at, to: `/outbreaks#${o.id}`, who: true }));
  const words = names.flatMap(namesOf); if (!words.length) return [];
  // bird flu and pig flu carry the word influenza, but they are not the flu that a reader with a cough has
  const animal = (t) => /\bH\d+N\d+\b|avian|bird flu|swine|zoonotic/i.test(t), wantsAnimal = words.some((w) => animal(w));
  const about = (t) => words.some((w) => wordIn(t, w) && (wantsAnimal || !/^(flu|influenza)$/.test(w) || !animal(t))), fresh = (at) => now - Date.parse(at) < DAYS * 86_400_000;
  const who = outbreaks.flatMap((o) => o.reports.filter((r) => about(r.title)).slice(0, 1).map((r) => ({ title: r.title, at: r.at, to: r.url, who: true })));
  const own = news.filter((n) => about(n.title) && fresh(n.created_at) && !["health", "training"].includes(n.info?.section)).map((n) => ({ title: n.title, at: n.created_at, to: `/news/${n.slug}`, who: false }));
  return [...own.slice(0, 2), ...who.slice(0, 2)].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 3);
}
let asked = null;
/** The WHO list, asked for once in a visit. */
export const outbreaksNow = () => (asked ??= readOutbreaks(9000).catch(() => { asked = null; return []; }));
export const currentFor = async (names, news) => pickNow(names, news, await outbreaksNow());
