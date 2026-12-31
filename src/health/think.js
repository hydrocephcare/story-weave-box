// The reasoning behind the symptom search. Every condition starts with how common it is, and each sign that is there or not there makes it more or less likely
// (Bayes' rule). The next question is the one whose answer would tell the remaining causes apart best. It runs on the reader's own device.
import { CONDITIONS } from "./conditions.js";
import { SIGNS, signOf } from "./signs.js";

const HAS = [0.012, 0.08, 0.22, 0.45, 0.7, 0.9], COMMON = [0, 0.004, 0.02, 0.07, 0.18, 0.4, 0.8];
/** How often a sign is met in everybody who looks something up; common signs say less. */
const BACK = Object.fromEntries(SIGNS.map((s) => { const n = CONDITIONS.reduce((a, c) => a + HAS[c.signs[s.id] ?? 0] * COMMON[c.common], 0), d = CONDITIONS.reduce((a, c) => a + COMMON[c.common], 0); return [s.id, n / d]; }));
/** A telling sign that a condition does not explain counts strongly against it. */
const chance = (c, id) => { const w = c.signs[id] ?? 0; return w ? HAS[w] : signOf[id].risk ? HAS[1] / 2 : Math.min(HAS[0], BACK[id] * 0.06); };
/** Facts such as pregnancy that some conditions cannot do without. */
const NEEDS = { preeclampsia: ["pregnant"], ectopic: ["periodmiss", "pregnant", "vbleed"], angina: ["chestpain", "pressure"], copd: ["breathless", "longcough", "cough"], malaria: ["fever", "chills"], growth: ["weightloss", "longcough", "bloodcough", "bloodystool", "swallow", "voice"], hiv: ["sex", "whitemouth", "glands"], sti: ["discharge", "burnpee", "testicle"], sickle: ["jointpain", "aches", "chestpain"] };

/** The conditions that fit, most likely first: { c, share, fits, missing, against }. */
export function rank(yes, no = []) {
  const given = yes.filter((id) => signOf[id]); if (!given.length) return [];
  const all = CONDITIONS.filter((c) => given.some((id) => (c.signs[id] ?? 0) > 0) && !(NEEDS[c.id] && !NEEDS[c.id].some((id) => given.includes(id)))).map((c) => {
    let score = Math.log(COMMON[c.common]);
    for (const id of given) score += Math.log(chance(c, id) / BACK[id]);
    for (const id of no) if (signOf[id]) score += Math.log((1 - chance(c, id)) / (1 - BACK[id]));
    return { c, score };
  }).sort((a, b) => b.score - a.score);
  if (!all.length) return [];
  const top = all[0].score, sum = all.reduce((n, x) => n + Math.exp(x.score - top), 0);
  return all.map(({ c, score }) => ({ c, share: Math.exp(score - top) / sum, fits: given.filter((id) => (c.signs[id] ?? 0) > 0), odd: given.filter((id) => !(c.signs[id] > 0) && !signOf[id].risk), missing: no.filter((id) => (c.signs[id] ?? 0) >= 3) }));
}
/** The causes worth showing: the likely ones, and separately the dangerous ones that must not be missed. */
export function shortList(yes, no = [], most = 5) {
  const all = rank(yes, no), likely = all.filter((x, i) => i < most && (x.share > 0.025 || i < 3));
  const miss = all.filter((x) => !likely.includes(x) && x.c.level >= 2 && x.share > 0.002 && (yes.filter((id) => !signOf[id].risk).length > 1 ? x.fits.length >= 2 : x.fits.some((id) => x.c.signs[id] >= 4))).sort((a, b) => b.c.level - a.c.level || b.share - a.share).slice(0, 3);
  return { likely, miss };
}
export const howLikely = (share, first) => (share > 0.45 ? "Best match" : share > 0.18 || first ? "Likely" : share > 0.06 ? "Possible" : "Less likely");

const entropy = (list) => { const sum = list.reduce((a, b) => a + b, 0); return sum ? -list.reduce((a, p) => a + (p > 0 ? (p / sum) * Math.log2(p / sum) : 0), 0) : 0; };
/** The most useful next question, or null when nothing would change the picture. */
export function nextSign(yes, no = [], skipped = []) {
  const all = rank(yes, no).slice(0, 14); if (all.length < 2) return null;
  const known = new Set([...yes, ...no, ...skipped]), now = entropy(all.map((x) => x.share));
  let best = null, most = 0.035;
  for (const s of SIGNS) {
    if (known.has(s.id)) continue;
    const p = all.map((x) => x.share * chance(x.c, s.id)), n = all.map((x) => x.share * (1 - chance(x.c, s.id))), py = p.reduce((a, b) => a + b, 0), pn = n.reduce((a, b) => a + b, 0);
    let gain = now - (py * entropy(p) + pn * entropy(n)) / (py + pn);
    // a danger sign is worth asking about as soon as a cause on the list can bring it
    if (s.danger && all.some((x) => x.share > 0.01 && (x.c.signs[s.id] ?? 0) >= 3)) gain += 0.12;
    if (gain > most) { most = gain; best = s; }
  }
  return best;
}

const PAIRS = [["fever", "neck"], ["fever", "confused"], ["breathless", "chestpain"], ["breathless", "faint"], ["pregnant", "vbleed"], ["pregnant", "vision"], ["pregnant", "belly"], ["periodmiss", "lowerbelly"], ["chestpain", "faint"], ["hives", "breathless"], ["eyepain", "vision"], ["rightlower", "fever"], ["testicle", "vomit"]];
const SAME_DAY = [["jaundice"], ["bloodystool", "fever"], ["fever", "flank"], ["fever", "rash"], ["fever", "gumpain"], ["fever", "malariaarea"], ["fever", "swallow"], ["oneleg"], ["breathless"], ["chestpain"], ["faint"], ["vision"], ["child", "fever"], ["pregnant", "fever"], ["fever", "hotskin"], ["hotjoint", "fever"], ["testicle"], ["bloodcough"], ["fever", "gumbleed"]];
/** How soon care is needed: 3 now, 2 today, 1 in the next days, 0 at home. `why` names the signs that decide it. */
export function howSoon(yes, no = []) {
  const has = (l) => l.every((id) => yes.includes(id)), danger = yes.filter((id) => signOf[id]?.danger);
  if (danger.length) return { level: 3, why: danger };
  const pair = PAIRS.find(has); if (pair) return { level: 3, why: pair };
  const day = SAME_DAY.find(has); if (day) return { level: 2, why: day };
  const all = rank(yes, no), heavy = all.filter((x) => x.share > 0.3);
  const level = Math.max(0, ...heavy.map((x) => x.c.level)), first = all[0];
  return { level: Math.min(2, heavy.length ? level : first ? Math.min(1, first.c.level) : 0), why: [] };
}
export const SOON = [
  { short: "Care at home", title: "This can usually start with care at home", text: "Come back to these questions if a new sign appears." },
  { short: "See someone this week", title: "See a health worker in the next few days", text: "It is not an emergency, but a test or an examination will settle it." },
  { short: "Get seen today", title: "Get seen today", text: "A clinic, a dentist or a doctor should look at this today." },
  { short: "Emergency", title: "Get emergency care now", text: "One of these signs can be life-threatening. Call an ambulance or go to the nearest hospital." },
];
export const listOf = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
export const lower = (id) => signOf[id].say;

/** A condition's name inside a sentence: "herpes mouth infection", but "HIV" and "Crohn's disease". */
export const calm = (c) => { const n = c.name.replace(/\s*\(.*?\)/, "").replace(/, early infection/, ""); return /^([A-Z]{2}|Crohn)/.test(n) ? n : n[0].toLowerCase() + n.slice(1); };
/** Two to four sentences that answer at once. */
export function answerOf(yes, no = []) {
  const { likely, miss } = shortList(yes, no), signs = yes.filter((id) => !signOf[id].risk).map(lower), s = howSoon(yes, no); if (!likely.length) return "";
  const names = likely.slice(0, 3).map((x) => calm(x.c)), all = likely.slice(0, 3).filter((x) => x.fits.length === yes.length).map((x) => calm(x.c));
  return `The most likely ${names.length > 1 ? "causes" : "cause"} of ${listOf(signs)}${signs.length > 1 ? " together" : ""} ${names.length > 1 ? "are" : "is"} ${listOf(names)}.`
    + (signs.length > 1 && all.length && all.length < names.length ? ` ${listOf(all).replace(/^./, (x) => x.toUpperCase())} ${all.length > 1 ? "explain" : "explains"} all of them.` : "")
    + (miss.length ? ` Less likely, but not to be missed: ${listOf(miss.slice(0, 2).map((x) => calm(x.c)))}.` : "")
    + ` ${["It can usually be looked after at home at first.", "See a health worker in the next few days.", "Get seen today.", "This needs emergency care now."][s.level]}`;
}

/** Sets of signs that people look up together. Each has a page of its own. */
export const TOGETHER = `yellowtongue fever gumpain|butterfly jointpain|butterfly itch|butterfly fever|butterfly tired|fever headache|fever headache aches|fever chills|fever chills sweats|fever cough|fever throat|fever rash|fever vomit|fever diarrhoea|fever belly|fever jointpain|fever neck headache|fever headache vomit|fever mouthsores|fever gumpain|fever flank|fever burnpee|fever jaundice|fever eyepain|fever tired|cough bloodcough|cough sweats weightloss|cough breathless|cough chestpain|cough runny throat|longcough|headache nausea|headache vision|headache dizzy|headache light|headache neck|dizzy nausea|dizzy tired|dizzy palpit|chestpain breathless|chestpain cough|chestpain effort|chestpain palpit|heartburn chestpain|heartburn cough|belly diarrhoea|belly vomit|belly bloating|belly bloodystool|belly fever vomit|belly backpain|upperbelly nausea|upperbelly backpain|rightupper nausea|rightlower nausea fever|lowerbelly burnpee|lowerbelly discharge|lowerbelly periodmiss|lowerbelly backpain|diarrhoea vomit|diarrhoea bloodystool|constipation bloating|jaundice darkurine|jaundice itch|jaundice tired|burnpee discharge|burnpee oftenpee|oftenpee thirst|bloodpee flank|backpain legshoot|backpain burnpee|backpain numb|jointpain morningstiff|jointpain rash|jointpain tired|itch rash|itch nightitch|rash throat|hives faceswell|redeye eyedischarge|redeye eyepain vision|earpain throat|earpain fever|throat swallow|throat glands|throat tonsil fever|throat mouthsores|mouthsores gumpain|gumbleed badbreath|gumbleed bruises|yellowtongue badbreath|yellowtongue throat|whitemouth throat|toothache faceswell|toothache earpain|toothache headache|tired hairloss|tired weightgain cold|tired weightloss|tired breathless|tired pale|palpit breathless|palpit worry|palpit weightloss tremor|legswell breathless|oneleg breathless|numb backpain|periodmiss nausea|periodmiss weightgain|heavyperiod tired|periodpain vomit|vbleed lowerbelly|nosleep worry|sad tired|worry chestpain|weightloss thirst oftenpee|sweats weightloss|sweats glands|glands throat tired|facepain runny|facepain toothache|nosmell runny|voice throat|spin nausea`.split("|").map((l) => { const ids = l.split(" "); return { ids, slug: ids.map((id) => signOf[id].slug).join("-and-") }; });

const title = (ids) => listOf(ids.map((id, i) => (i ? lower(id) : signOf[id].name)));
/** Every page about signs: single ones and those looked up together. */
export const SIGN_PAGES = [...SIGNS.filter((s) => !s.risk).map((s) => ({ slug: s.slug, ids: [s.id] })), ...TOGETHER.filter((t) => t.ids.length > 1)].map((p) => ({ ...p, name: title(p.ids) }));
export const signPage = (slug) => SIGN_PAGES.find((p) => p.slug === slug);
export const conditionOf = (slug) => CONDITIONS.find((c) => c.slug === slug || c.id === slug);
/** Conditions that look alike: they share the most telling signs. */
export function lookAlikes(c, most = 4) {
  return CONDITIONS.filter((o) => o !== c).map((o) => { const both = Object.keys(c.signs).filter((k) => (o.signs[k] ?? 0) >= 2 && c.signs[k] >= 2 && !signOf[k].risk); return { o, both, n: both.reduce((n, k) => n + c.signs[k] * o.signs[k] * (1 - BACK[k]), 0) / Math.sqrt(Object.keys(o.signs).length) }; }).filter((x) => x.both.length > 1).sort((a, b) => b.n - a.n).slice(0, most);
}
/** What one of the two has and the other has not. */
export const tellApart = (a, b) => Object.keys(a.signs).filter((k) => a.signs[k] >= 3 && (b.signs[k] ?? 0) <= 1 && !signOf[k].risk).sort((x, y) => a.signs[y] - a.signs[x]).slice(0, 3);
