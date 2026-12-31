// The page of a symptom and the page of a condition, as plain data. The app and the server draw the same parts, so readers, search engines and AI tools
// all get the same text. Every heading is a question people type, and the first words under it are the answer.
import { CONDITIONS } from "./conditions.js";
import { SIGN_CARE } from "./signCare.js";
import { CONDITION_SOURCE, SIGN_SOURCE, medline } from "./sources.js";
import { signOf } from "./signs.js";
import { SIGN_PAGES, SOON, answerOf, calm, howLikely, howSoon, listOf, lookAlikes, lower, rank, shortList, signPage, tellApart } from "./think.js";

export const shortName = (id) => signOf[id].say;
const cap = (t) => t.replace(/^./, (x) => x.toUpperCase());
const titleCase = (t) => t.split(" ").map((w, i) => (i && /^(and|or|of|the|in|on|to|for|with|a|an|by|vs|at|from|when|you|down)$/.test(w) ? w : w.replace(/^\(?[a-z]/, (x) => x.toUpperCase()))).join(" ");
const fit = (...list) => list.find((t) => t.length <= 62) ?? list.at(-1).slice(0, 62);
const TITLES = { jaundice: "Jaundice (Yellow Eyes or Skin)", spin: "Vertigo", palpit: "Heart Palpitations", yellowtongue: "Yellow Tongue" };
const brand = (t) => (t.length <= 46 ? `${t} | OmpathStudy` : t);
/** A description of at most 155 letters that ends with a whole sentence or word. */
const describe = (t) => { if (t.length <= 155) return t; const s = t.slice(0, 155), dot = s.lastIndexOf(". "); return dot > 90 ? s.slice(0, dot + 1) : `${s.slice(0, 152).replace(/\s+\S*$/, "").replace(/[,;:]$/, "")}.`; };
const plural = (ids) => ids.length > 1 || /s$/.test(shortName(ids[0])) && !/(ness|loss)$/.test(shortName(ids[0]));
const p = (text) => ({ kind: "p", text }), ul = (items) => ({ kind: "ul", items }), ol = (items) => ({ kind: "ol", items });
const HOW = ["", "Rarely", "Sometimes", "Often", "Usually", "Nearly always"];
export const conditionPath = (c) => `/conditions/${c.slug}`;
export const topicPathOf = (c) => (c.topic ? `/topic/${c.topic}` : "");
/** Conditions with a page of their own. "Cancer" is only a reminder in the lists. */
export const CONDITION_PAGES = CONDITIONS.filter((c) => c.id !== "growth");
const COMMON_WORDS = ["", "rare", "uncommon", "fairly common", "common", "very common", "one of the most common illnesses there is"];

const comboWords = (name, likely) => { const n = likely.slice(0, 3).map((x) => calm(x.c)); return [`${cap(name)} together: causes such as ${listOf(n)}, how to tell them apart, and when to get care.`, `${cap(name)}: causes such as ${listOf(n.slice(0, 2))}, how to tell them apart, and when to get care.`, `${cap(name)}: the likely causes, how to tell them apart, and when to get care.`].find((t) => t.length <= 155) ?? ""; };
/** "Angina is the heart short of blood": the first words of a definition name the thing. */
const define = (c, name, is) => (/^(A|An|The) /.test(c.what) ? `${cap(name)} ${is} ${c.what[0].toLowerCase()}${c.what.slice(1)}` : `${cap(name)}: ${c.what[0].toLowerCase()}${c.what.slice(1)}`);
/** The same causes as a student needs them: what separates each one, how it is confirmed, what is done, and the full study page. */
const studyRows = (list) => list.filter((c) => c.id !== "growth").map((c) => ({ to: conditionPath(c), name: c.name, clue: c.clue, tests: c.tests, plan: c.plan, topic: topicPathOf(c) }));
/** { path, name, title, description, lead, level, ids, sections, faq, sources, related } of a symptom, or of symptoms that come together. */
export function symptomPage(slug) {
  const page = signPage(slug); if (!page) return null;
  const { ids } = page, one = ids.length === 1, main = signOf[ids[0]], names = ids.map(shortName), name = listOf(names), are = plural(ids) ? "are" : "is", s = howSoon(ids);
  const short = shortList(ids, [], one ? 8 : 6), miss = short.miss;
  // the page of one sign also names every cause that nearly always brings it, however rare
  const likely = one ? rank(ids).filter((x, i) => i < 3 || x.share > 0.03 || x.c.signs[ids[0]] >= 4).slice(0, 9) : short.likely, first = likely[0], together = one ? "" : " together";
  const causes = { kind: "causes", rows: likely.map((x, i) => ({ to: x.c.id === "growth" ? "" : conditionPath(x.c), name: x.c.name, what: x.c.what, clue: x.c.clue, soon: SOON[x.c.level].short, level: x.c.level, fit: howLikely(x.share, i === 0) })) };
  const danger = [...new Set([...miss.map((x) => x.c), ...likely.map((x) => x.c)].filter((c) => c.level >= 2))].slice(0, 5);
  const red = ["Trouble breathing, chest pain or blue lips", "Confusion, fainting, a fit, or being very hard to wake", "A stiff neck, or a rash that does not fade when you press a glass on it", "Weakness on one side, or trouble speaking"];
  // what the first causes bring that the others do not
  const apart = likely.slice(0, 4).flatMap((x) => { const other = likely.find((o) => o !== x)?.c, only = other ? tellApart(x.c, other).filter((k) => !ids.includes(k)) : []; return only.length ? [`${cap(calm(x.c))} usually also brings ${listOf(only.map(shortName))}.`] : []; });
  const sections = [
    ...(one ? [{ id: "what", h: /^(fever|butterfly|chills|jaundice|spin|panic|hives)$/.test(main.id) ? `What ${are} ${main.id === "butterfly" ? "a " : ""}${name}?` : `What ${are === "are" ? "do" : "does"} ${name} mean?`, blocks: [p(main.about), ...(SIGN_CARE[main.id] ? [p(`How long does it last? ${SIGN_CARE[main.id].long}`)] : [])] }] : [{ id: "meaning", h: `What does it mean to have ${name}${together}?`, blocks: [p(answerOf(ids)), ul(ids.map((id) => `${cap(shortName(id))}: ${signOf[id].about}`))] }]),
    { id: "causes", h: one ? `What causes ${main.id === "butterfly" ? "a " : ""}${name}?` : `What are the possible causes?`, blocks: [p(`The cause that fits ${one ? "most often" : "all the signs best"} comes first, with what usually gives it away.`), causes] },
    ...(apart.length > 1 ? [{ id: "difference", h: `How can you tell the causes apart?`, blocks: [ul(apart)] }] : []),
    { id: "care", h: `What can you do at home?`, blocks: [ol([...new Set(ids.flatMap((id) => (SIGN_CARE[id]?.help ?? []).slice(0, one ? 6 : 3)))].slice(0, 8)), ...(s.level > 1 ? [p(`These steps help while you arrange care. They do not replace it: ${s.level === 3 ? "this needs an emergency department now" : "a health worker should look at this today"}.`)] : [])] },
    { id: "doctor", h: `When should you see a doctor?`, blocks: [p(`${SOON[s.level].title}. ${SOON[s.level].text}`), { kind: "urgent", title: "Go to hospital now if there is", items: [...ids.filter((id) => signOf[id].danger).map((id) => signOf[id].name), ...red].slice(0, 5) }, ...(danger.length ? [p("Causes that a health worker must rule out:"), ul(danger.map((c) => `${cap(calm(c))}: ${c.clue}`))] : [])] },
    { id: "tests", h: `Which tests find the cause?`, blocks: [ul(likely.filter((x) => !/^None|^No test|^Usually none/.test(x.c.tests)).slice(0, 6).map((x) => `${cap(calm(x.c))}: ${x.c.tests}`))] },
  ].filter((x) => x.blocks.every((b) => !b.items || b.items.length));
  const faq = [
    ...(one ? SIGN_CARE[main.id]?.faq ?? [] : [
      { q: `What illness causes ${name}?`, a: `${cap(listOf(likely.slice(0, 3).map((x) => calm(x.c))))} are the ones to think of first. ${first.c.clue}` },
      { q: `Are ${name}${together} serious?`, a: `${SOON[s.level].title}. ${s.level > 1 ? SOON[s.level].text : "Watch for new signs, and get care if it does not improve in 3 days."}` },
      ...ids.flatMap((id) => (SIGN_CARE[id]?.faq ?? []).slice(0, 1)),
    ]),
  ];
  const sources = [...new Set([...ids.map((id) => SIGN_SOURCE[id]), ...likely.slice(0, 4).map((x) => CONDITION_SOURCE[x.c.id])].filter(Boolean))].slice(0, 6).map(medline);
  const related = SIGN_PAGES.filter((o) => o !== page && (one ? o.ids.length > 1 && o.ids.includes(ids[0]) : o.ids.length > 1 ? o.ids.filter((id) => ids.includes(id)).length > (ids.length > 2 ? 1 : 0) : ids.includes(o.ids[0]))).slice(0, 9).map((o) => ({ to: `/symptoms/${o.slug}`, name: cap(listOf(o.ids.map(shortName))) }));
  const T = (one && TITLES[main.id]) || titleCase(name), tail = ids.includes("butterfly") && one ? "What It Looks Like, Causes, Treatment" : one ? "Causes, Treatment, When to Worry" : "Causes and What to Do";
  const title = brand(fit(`${T}: ${tail}`, `${T}: Causes and Treatment`, `${T}: Causes`, T));
  const lead = one ? `${main.about} ${likely.length > 1 ? `The most common causes are ${listOf(likely.slice(0, 3).map((x) => calm(x.c)))}.` : ""}`.trim() : answerOf(ids);
  return { path: `/symptoms/${page.slug}`, kind: "symptom", name: cap(name), title, description: describe(one ? `${main.about} See the causes, what helps at home, and when to see a doctor.` : comboWords(name, likely)), lead, level: s.level, ids, sections, faq, sources, related, study: studyRows(likely.slice(0, 7).map((x) => x.c)), glance: [["Most often", cap(listOf(likely.slice(0, 2).map((x) => calm(x.c))))], ...(one && SIGN_CARE[main.id] ? [["How long", SIGN_CARE[main.id].long]] : []), ...(SIGN_CARE[main.id]?.help?.[0] ? [["First step", SIGN_CARE[main.id].help[0]]] : [])], likely: likely.map((x) => x.c), now: likely.filter((x) => ids.every((id) => (x.c.signs[id] ?? 0) >= 3)).map((x) => x.c.name), crumb: { to: "/symptoms", label: "Symptoms" } };
}

/** The page of a condition, for the public. The study page of the same subject is on the main site. */
export function conditionPage(slug) {
  const c = CONDITION_PAGES.find((x) => x.slug === slug); if (!c) return null;
  const name = calm(c), signs = Object.entries(c.signs).filter(([id]) => !signOf[id].risk).sort((a, b) => b[1] - a[1]), risks = Object.entries(c.signs).filter(([id, w]) => signOf[id].risk && w > 1), like = lookAlikes(c);
  const top = signs.filter(([, w]) => w >= 4).slice(0, 5).map(([id]) => shortName(id)), warn = signs.filter(([id]) => signOf[id].danger);
  const many = /s$/.test(name) && !/(itis|osis|ness|ess|us|aids|diabetes|pancreas|measles|herpes|scabies|syphilis|sis)$/i.test(name), is = many ? "are" : "is", have = many ? "have" : "has";
  const help = [...new Set(signs.slice(0, 3).flatMap(([id]) => (SIGN_CARE[id]?.help ?? []).slice(0, 2)))].slice(0, 5);
  const seen = signs.filter(([id]) => signPage(signOf[id].slug));
  const sections = [
    { id: "what", h: `What ${is} ${name}?`, blocks: [p(`${define(c, name, is)} ${many ? "They are" : "It is"} ${COMMON_WORDS[c.common]}.`), p(c.clue)] },
    { id: "symptoms", h: `What are the symptoms of ${name}?`, blocks: [p(`${top.length ? `The main ones are ${listOf(top)}.` : ""} Not everybody has all of them.`.trim()), { kind: "signs", rows: seen.map(([id, w]) => ({ to: `/symptoms/${signOf[id].slug}`, name: signOf[id].name, how: HOW[w], w })) }] },
    ...(risks.length ? [{ id: "risk", h: `Who is more likely to get ${many ? "them" : "it"}?`, blocks: [ul(risks.map(([id]) => ({ malariaarea: "People who live in, or have just visited, a malaria area", pregnant: "Pregnant women", smoker: "People who smoke", child: "Children under 5", older: "People over 60", unsafe: "People who had unsafe food or water, or live with someone who is ill", sex: "People with a new partner, or who have sex without a condom", effort: "People who notice it with effort, such as climbing stairs", injury: "People who had an injury or lifted something heavy" })[id]))] }] : []),
    { id: "tests", h: `How ${is} ${name} diagnosed?`, blocks: [p(c.tests)] },
    { id: "treatment", h: `How ${is} ${name} treated?`, blocks: [p(c.plan), ...(c.level < 2 && help.length ? [p("What helps meanwhile:"), ul(help)] : [])] },
    ...(like.length ? [{ id: "alike", h: `What can be mistaken for ${name}?`, blocks: [{ kind: "alike", rows: like.map(({ o, both }) => ({ to: o.id === "growth" ? "" : conditionPath(o), name: o.name, both: cap(listOf(both.slice(0, 3).map(shortName))), other: tellApart(o, c).length ? cap(listOf(tellApart(o, c).map(shortName))) : o.clue })) }] }] : []),
    { id: "doctor", h: `When should you see a doctor?`, blocks: [p(`${SOON[c.level].title}. ${SOON[c.level].text}`), { kind: "urgent", title: "Go to hospital now if there is", items: [...warn.map(([id]) => signOf[id].name), "Trouble breathing or chest pain", "Confusion, fainting or a fit", "Vomiting everything, or no urine for 8 hours"].slice(0, 5) }] },
  ];
  const faq = [
    { q: `What are the first signs of ${name}?`, a: `${top.length ? `${cap(listOf(top.slice(0, 3)))}. ` : ""}${c.clue}` },
    { q: `Can ${name} go away without treatment?`, a: c.level === 0 ? `Usually yes. ${c.plan}` : c.level === 1 ? `Do not count on it. A test or an examination should decide. ${c.plan}` : `No. ${SOON[c.level].title}. ${c.plan}` },
    { q: `Which test shows ${name}?`, a: c.tests },
  ];
  const T = titleCase(c.name), short = titleCase(name);
  const sources = [CONDITION_SOURCE[c.id], ...signs.slice(0, 2).map(([id]) => SIGN_SOURCE[id])].filter((x, i, l) => x && l.indexOf(x) === i).map(medline);
  return { path: conditionPath(c), kind: "condition", name: c.name, title: brand(fit(`${T}: Symptoms, Causes, Treatment`, `${short}: Symptoms, Causes, Treatment`, `${short}: Symptoms and Treatment`, `${short}: Symptoms`)), description: describe(`${define(c, name, is)} ${top.length ? `Main symptoms: ${listOf(top.slice(0, 3))}. ` : ""}See the tests, the treatment and when to get care.`), lead: `${define(c, name, is)} ${c.clue}`, level: c.level, study: studyRows([c]), glance: [["How common", cap(COMMON_WORDS[c.common])], ["Test", c.tests], ["Treatment", c.plan]], ids: signs.slice(0, 4).map(([id]) => id), sections, faq, sources, topic: topicPathOf(c), related: like.filter((x) => x.o.id !== "growth").map(({ o }) => ({ to: conditionPath(o), name: o.name })), condition: c, crumb: { to: "/conditions", label: "Conditions" } };
}

// ---------------------------------------------------------------- links inside the text
const TERMS = (() => {
  const m = new Map(), add = (word, to) => { const w = word.toLowerCase().trim(); if (w.length > 3 && !m.has(w)) m.set(w, to); };
  for (const c of CONDITION_PAGES) { add(calm(c), conditionPath(c)); const inside = /\(([^,)]+)\)/.exec(c.name)?.[1]; if (inside) add(inside, conditionPath(c)); }
  for (const s of SIGN_PAGES) if (s.ids.length === 1) { add(shortName(s.ids[0]), `/symptoms/${s.slug}`); add(lower(s.ids[0]), `/symptoms/${s.slug}`); }
  for (const [w, id] of [["asthma attack", "asthma"], ["strep throat", "tonsillitis"], ["reflux", "gerd"], ["ulcer", "ulcer"], ["low iron", "anaemia"], ["anaemia", "anaemia"], ["tuberculosis", "tb"], ["stroke", "stroke"], ["heart attack", "mi"], ["fibroids", "fibroids"], ["migraine", "migraine"], ["lupus", "lupus"], ["high sugar", "diabetes"], ["bladder infection", "uti"], ["kidney disease", "kidney"], ["trench mouth", "trench"], ["thyroid", "hyperthy"], ["tooth abscess", "abscess"], ["influenza", "flu"], ["rheumatoid arthritis", "ra"], ["gallstones", "gallstones"], ["hepatitis", "hepatitis"], ["piles", "piles"], ["shingles", "shingles"], ["chickenpox", "chickenpox"], ["scabies", "scabies"], ["gout", "gout"]]) { const c = CONDITION_PAGES.find((x) => x.id === id); if (c) m.set(w, conditionPath(c)); }
  for (const w of ["cancer", "tongue", "itching all over"]) m.delete(w);
  return m;
})();
const FINDER = new RegExp(`(?<![\\w-])(${[...TERMS.keys()].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\w-])`, "gi");
/** Text in pieces: plain strings, and { to, text } for a disease or symptom that has a page. Each page is linked once; `used` remembers it over a whole page. */
export function linked(text, used = new Set()) {
  const out = []; let last = 0;
  for (const m of text.matchAll(FINDER)) { const to = TERMS.get(m[0].toLowerCase()); if (used.has(to)) continue; used.add(to); if (m.index > last) out.push(text.slice(last, m.index)); out.push({ to, text: m[0] }); last = m.index + m[0].length; }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** The symptoms by part of the body, for the list on the symptom page. */
export const SIGN_GROUPS = [
  ["Whole body", "fever chills sweats tired weightloss weightgain appetite aches pale bruises thirst cold heat glands"], ["Head and nerves", "headache onehead worsthead dizzy spin faint light neck numb weakside confused seizure tremor"],
  ["Eyes", "redeye eyedischarge eyepain vision jaundice"], ["Ears, nose and throat", "throat swallow tonsil voice runny sneeze facepain nosmell earpain snore"], ["Mouth and teeth", "yellowtongue whitemouth mouthsores gumpain gumbleed badbreath drymouth toothache"],
  ["Chest and breathing", "cough phlegm longcough bloodcough breathless wheeze chestpain pressure breathpain palpit"], ["Stomach and bowel", "belly upperbelly rightupper rightlower lowerbelly cramps nausea vomit diarrhoea constipation bloating heartburn bloodystool blackstool vomitblood palestool"],
  ["Urine and sexual health", "burnpee oftenpee bloodpee darkurine flank discharge genitalsore testicle"], ["Periods", "periodmiss heavyperiod periodpain vbleed"], ["Skin and hair", "rash butterfly itch nightitch hives blisters bandrash ringrash hotskin faceswell hairloss"],
  ["Back, joints and legs", "backpain legshoot jointpain hotjoint morningstiff legswell oneleg"], ["Mind and sleep", "sad worry panic nosleep"],
].map(([name, ids]) => ({ name, list: ids.split(" ").map((id) => ({ id, to: `/symptoms/${signOf[id].slug}`, name: cap(shortName(id)) })) }));
/** What people look up together most, for the front page and the symptom page. */
export const TOGETHER_LIST = SIGN_PAGES.filter((s) => s.ids.length > 1).map((s) => ({ to: `/symptoms/${s.slug}`, name: cap(listOf(s.ids.map(shortName))) }));
