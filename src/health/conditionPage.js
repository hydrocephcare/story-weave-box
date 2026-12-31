// The page of a condition: a full article in the order readers ask, built from the condition's facts and its text in articles/. The app and the server draw the same parts.
import { ARTICLES } from "./articles/index.js";
import { SIGN_CARE } from "./signCare.js";
import { CONDITION_SOURCE, SIGN_SOURCE, medline } from "./sources.js";
import { CONDITION_PAGES, brand, cap, conditionPath, describe, fit, shortName, titleCase, topicPathOf } from "./signPages.js";
import { signOf } from "./signs.js";
import { SOON, calm, listOf, lookAlikes, signPage, tellApart } from "./think.js";

const p = (text) => ({ kind: "p", text }), ul = (items) => ({ kind: "ul", items }), ps = (list) => list.map(p);
const HOW = ["", "Rarely", "Sometimes", "Often", "Usually", "Nearly always"];
/** Early pregnancy is not an illness, so its questions are other ones. */
const HEADS = { earlypreg: { causes: "Why do the signs of early pregnancy appear?", risk: "Who should take a pregnancy test?", tests: "How do you know that you are pregnant?", treat: "What should you do in early pregnancy?", prevent: "What keeps you and the baby safe?", worse: "Which signs in early pregnancy are dangerous?" } };

export function conditionPage(slug) {
  const c = CONDITION_PAGES.find((x) => x.slug === slug); if (!c) return null;
  const a = ARTICLES[c.id], name = calm(c), all = Object.entries(c.signs).sort((x, y) => y[1] - x[1]), signs = all.filter(([id]) => !signOf[id].risk), like = lookAlikes(c);
  const top = signs.filter(([, w]) => w >= 4).slice(0, 5).map(([id]) => shortName(id)), warn = signs.filter(([id]) => signOf[id].danger), seen = signs.filter(([id]) => signPage(signOf[id].slug));
  const many = /s$/.test(name) && !/(itis|osis|ness|ess|us|aids|diabetes|pancreas|measles|herpes|scabies|syphilis|shingles|sis)$/i.test(name), is = many ? "are" : "is", H = HEADS[c.id] ?? {};
  const help = c.level < 2 ? [...new Set(signs.slice(0, 3).flatMap(([id]) => (SIGN_CARE[id]?.help ?? []).slice(0, 2)))].slice(0, 4) : [];
  const sections = [
    { id: "what", h: `What ${is} ${name}?`, blocks: ps(a.about) },
    { id: "symptoms", h: `What are the symptoms of ${name}?`, blocks: [p(`${top.length ? `The main ones are ${listOf(top)}. ` : ""}${c.clue}`), { kind: "signs", rows: seen.map(([id, w]) => ({ to: `/symptoms/${signOf[id].slug}`, name: signOf[id].name, how: HOW[w] })) }] },
    { id: "causes", h: H.causes ?? `What causes ${name}?`, blocks: ps(a.causes) },
    { id: "risk", h: H.risk ?? `Who is most at risk?`, blocks: [ul(a.risk)] },
    { id: "tests", h: H.tests ?? `How ${is} ${name} diagnosed?`, blocks: ps(a.tests) },
    { id: "treatment", h: H.treat ?? `How ${is} ${name} treated?`, blocks: [...ps(a.treat), ...(help.length ? [p("These steps can help you feel better meanwhile:"), ul(help)] : [])] },
    { id: "complications", h: H.worse ?? `What problems can ${name} cause?`, blocks: ps(a.worse) },
    { id: "doctor", h: "When should you see a doctor?", blocks: [p(`${SOON[c.level].title}. ${SOON[c.level].text}`), { kind: "urgent", title: "Go to hospital now if there is", items: [...warn.map(([id]) => signOf[id].name), "Trouble breathing or chest pain", "Confusion, fainting or a fit", "Vomiting everything, or no urine for 8 hours"].slice(0, 5) }] },
    { id: "prevention", h: H.prevent ?? `How can you prevent ${name}?`, blocks: [ul(a.prevent)] },
    { id: "outlook", h: "What can you expect?", blocks: ps(a.outlook) },
    ...(like.length ? [{ id: "alike", h: `What can be mistaken for ${name}?`, blocks: [{ kind: "alike", rows: like.map(({ o, both }) => ({ to: o.id === "growth" ? "" : conditionPath(o), name: o.name, both: cap(listOf(both.slice(0, 3).map(shortName))), other: tellApart(o, c).length ? cap(listOf(tellApart(o, c).map(shortName))) : o.clue })) }] }] : []),
  ];
  const T = titleCase(c.name), short = titleCase(name), what = `${c.what[0].toLowerCase()}${c.what.slice(1)}`, lead = `${c.what} ${c.clue}`;
  const sources = [CONDITION_SOURCE[c.id], ...signs.slice(0, 2).map(([id]) => SIGN_SOURCE[id])].filter((x, i, l) => x && l.indexOf(x) === i).map(medline);
  return { path: conditionPath(c), kind: "condition", name: c.name, short: name, title: brand(fit(`${T}: Symptoms, Causes, Treatment`, `${short}: Symptoms, Causes, Treatment`, `${short}: Symptoms and Treatment`, `${short}: Symptoms`)), description: describe(`${cap(name)}: ${what} ${top.length ? `Main symptoms: ${listOf(top.slice(0, 3))}. ` : ""}See the causes, the tests, the treatment and when to get care.`), lead, level: c.level,
    key: [...(top.length ? [`Main symptoms: ${listOf(top.slice(0, 4))}.`] : []), `Test: ${c.tests[0].toLowerCase()}${c.tests.slice(1)}`.replace(/^Test: (a |an |the )?no test/i, "No test"), `Treatment: ${c.plan}`, `${SOON[c.level].title}.`], test: c.tests, plan: c.plan, names: [c.name], ids: signs.slice(0, 4).map(([id]) => id), sections, faq: a.faq, sources, topic: topicPathOf(c), related: like.filter((x) => x.o.id !== "growth").map(({ o }) => ({ to: conditionPath(o), name: o.name })), condition: c, crumb: { to: "/conditions", label: "Conditions" } };
}
