// What the health pages already explain. The study topics ask here before anything is written, so that no AI is spent on a symptom or a medicine that has its page,
// and every topic can point to the plain page of the same subject.
import { subjectKey } from "../lib/subjects.js";
import { drugPage } from "./drugLink.js";
import { CONDITION_PAGES, conditionPath, shortName } from "./signPages.js";
import { signOf } from "./signs.js";
import { SIGN_PAGES, calm } from "./think.js";

const signs = new Map(), conditions = new Map(), topics = new Map();
for (const s of SIGN_PAGES) if (s.ids.length === 1) for (const w of [s.slug.replace(/-/g, " "), shortName(s.ids[0]), signOf[s.ids[0]].name, s.name]) if (!signs.has(subjectKey(w))) signs.set(subjectKey(w), { to: `/symptoms/${s.slug}`, name: signOf[s.ids[0]].name, kind: "symptom" });
for (const [w, slug] of [["malar rash", "butterfly-rash"], ["butterfly rash", "butterfly-rash"], ["butterfly malar rash", "butterfly-rash"]]) signs.set(subjectKey(w), { to: `/symptoms/${slug}`, name: "Butterfly (malar) rash", kind: "symptom" });
for (const c of CONDITION_PAGES) { const page = { to: conditionPath(c), name: c.name, kind: "condition" }; if (c.topic) topics.set(c.topic, page); for (const w of [c.name, calm(c), c.slug.replace(/-/g, " "), /\(([^)]+)\)/.exec(c.name)?.[1] ?? ""]) if (w && !conditions.has(subjectKey(w))) conditions.set(subjectKey(w), page); }

/** The page that already covers a symptom or a medicine: { to, name, kind } or null. A disease is not in it: its study notes are a page of their own. */
export function coveredBy(name) { const drug = drugPage(name); return signs.get(subjectKey(name)) ?? (drug ? { ...drug, kind: "medicine" } : null); }
/** The page in plain words about the subject of a topic, or null. */
export const plainPage = (slug, name) => topics.get(slug) ?? conditions.get(subjectKey(name)) ?? coveredBy(name);
