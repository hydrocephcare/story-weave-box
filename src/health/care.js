// Ask a doctor: what both the page and the server need to agree on. No database here, so the rules can be tested.
import { addressOf } from "../lib/hosts.js";
import { conditionPath } from "./signPages.js";
import { CONDITIONS } from "./conditions.js";
import { readSigns } from "./signs.js";
import { howSoon, shortList } from "./think.js";

/** Who may answer, and who registers them. The register is where an administrator checks the number. */
export const CADRES = ["Doctor", "Specialist doctor", "Dentist", "Clinical officer", "Nurse or midwife", "Pharmacist", "Physiotherapist", "Nutritionist or dietitian", "Psychologist or counsellor", "Laboratory scientist"];
export const REGISTERS = { KE: [["KMPDC", "Doctors and dentists", "https://kmpdc.go.ke/"], ["Clinical Officers Council", "Clinical officers", "https://clinicalofficerscouncil.org/"], ["Nursing Council of Kenya", "Nurses and midwives", "https://nckenya.com/"], ["Pharmacy and Poisons Board", "Pharmacists", "https://web.pharmacyboardkenya.org/"]] };
export const AGES = ["Under 1 month", "1 to 11 months", "1 to 4 years", "5 to 12 years", "13 to 17 years", "18 to 39 years", "40 to 64 years", "65 years or more"];
export const PLACES = ["At home", "In bed, too weak to get up", "At work or school", "In hospital", "Far from a clinic"];
export const SINCE = ["Today", "2 to 7 days", "1 to 4 weeks", "More than a month"];

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f<>]/g, " ").replace(/[ \t]+/g, " ").trim().slice(0, n);
const oneOf = (v, l) => (l.includes(v) ? v : "");
// people write numbers and addresses without thinking; a question is read by strangers, so these never get in
export const withoutContacts = (t) => String(t).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email removed]").replace(/(?:https?:\/\/|www\.)\S+/gi, "[link removed]").replace(/(?<![\d.])\+?\d(?:[\s-]?\d){8,13}(?![\d.])/g, "[number removed]");

/** A question that is fit to save, or { error } in words for the reader. */
export function readQuestion(b) {
  const body = withoutContacts(clip(b?.text, 3000));
  if (body.length < 30) return { error: "Write a little more: what you feel, where, and since when." };
  const about = { who: oneOf(b?.who, ["me", "child", "other"]) || "me", age: oneOf(b?.age, AGES), sex: oneOf(b?.sex, ["Woman", "Man"]), pregnant: b?.sex === "Woman" && Boolean(b?.pregnant), place: oneOf(b?.place, PLACES), since: oneOf(b?.since, SINCE), medicines: withoutContacts(clip(b?.medicines, 300)), illnesses: withoutContacts(clip(b?.illnesses, 300)) };
  if (!about.age) return { error: "Choose the age. It changes what an illness can be." };
  const first = body.split(/(?<=[.!?])\s|\n/)[0], title = first.length > 90 ? `${first.slice(0, 87).replace(/\s\S*$/, "")}...` : first;
  const r = signsOf(body, about), level = needsHospital(body, about) ? 3 : howSoon(r.yes, r.no).level;
  return { title, body, about, level, country: /^[A-Z]{2}$/.test(b?.country ?? "") ? b.country : "", all: Boolean(b?.all) };
}
// said in everyday words, these mean hospital now, whatever else the person writes
const NOW = /\b(?:blue|grey|gray) (?:lips?|tongue|face)|(?:lips?|tongue|face) (?:is|are|look\w*|turn\w*|went) (?:blue|grey|gray)|(?:chest|ribs?)\b.{0,25}\b(?:pull\w*|suck\w*|draw\w*) in|cannot (?:be )?wake|(?:won'?t|will not|does ?n'?t|not) wake up|unconscious|unresponsive|suicid|kill (?:my|him|her|them)sel|want to die|poison|swallowed .{0,25}(?:bleach|battery|acid|pills)|snake ?bite|bleeding .{0,20}(?:not|won'?t|does ?n'?t) stop/i;
const BABY = /(?:refus\w*|not|won'?t|stopped|unable to|cannot|can'?t)\b.{0,18}\b(?:feed\w*|breast\w*|suck\w*|drink\w*)|floppy|very sleepy|no tears|sunken|bulging|fast breathing|breath\w* (?:is )?(?:very |too |so )?fast/i;
export const needsHospital = (body, about = {}) => NOW.test(body) || (AGES.indexOf(about.age) >= 0 && AGES.indexOf(about.age) < 3 && BABY.test(body)) || (about.age === AGES[0] && /fever|hot body|temperature/i.test(body));
export function signsOf(body, about = {}) {
  const r = readSigns(body), child = AGES.indexOf(about.age) >= 0 && AGES.indexOf(about.age) < 4, more = [about.pregnant && "pregnant", child && "child"].filter(Boolean);
  return { yes: [...new Set([...r.yes, ...more])], no: r.no.filter((x) => !more.includes(x)) };
}
const MALARIA = new Set("AO BJ BF BI CM CF TD CG CD CI GQ ET GA GM GH GN GW KE LR MG MW ML MZ NE NG PG RW SN SL SO SS SD TZ TG UG ZM ZW".split(" "));
/** What we already know about the causes that fit, as notes for the AI. */
export function notesFor(body, about, country = "") {
  const r = signsOf(body, about); if (!r.yes.length) return "";
  const malaria = MALARIA.has(country) && r.yes.includes("fever") ? "Malaria is common in this country: with any fever it is the first thing to test for, so put it first.\n" : "";
  const { likely, miss } = shortList(r.yes, r.no);
  return malaria + [...likely, ...miss].slice(0, 7).map(({ c }) => `${c.name}: ${c.what} ${c.clue} Tests: ${c.tests}`).join("\n");
}
export const inWords = (q) => `${q.body}\nAge: ${q.about.age}. ${q.about.sex ? `Sex: ${q.about.sex}.` : ""} ${q.about.pregnant ? "Pregnant." : ""} ${q.about.since ? `For: ${q.about.since}.` : ""} ${q.about.place ? `Where: ${q.about.place}.` : ""} ${q.about.medicines ? `Medicines now: ${q.about.medicines}.` : ""} ${q.about.illnesses ? `Illnesses before: ${q.about.illnesses}.` : ""} ${q.country ? `Country: ${q.country}.` : ""}`.replace(/[ ]+/g, " ");

const BY_NAME = new Map(CONDITIONS.flatMap((c) => [[c.name.toLowerCase(), c], [c.name.replace(/\s*\(.*?\)/, "").toLowerCase(), c]]));
// a medicine that only a prescriber may give, or a dose, has no place in an answer that no doctor wrote
const DRUGS = /\b(?:antibiotics?|amoxicillin|azithromycin|ciprofloxacin|metronidazole|doxycycline|ceftriaxone|prednis\w+|dexamethasone|diazepam|tramadol|codeine|morphine|insulin|warfarin|misoprostol|\d+(?:\.\d+)?\s?(?:mg|mcg|ml)\b)/i;
const items = (v, n, size) => (Array.isArray(v) ? v : []).map((x) => clip(x, size)).filter((x) => x && !DRUGS.test(x)).slice(0, n);
/** The answer of the AI, made safe. Our own rule for danger signs can only raise how soon, never lower it. */
export function safeAnswer(made, level) {
  const causes = (Array.isArray(made?.causes) ? made.causes : []).map((c) => { const name = clip(c?.name, 80), known = BY_NAME.get(name.toLowerCase()); return { name, why: clip(c?.why, 260), check: clip(c?.check, 160), to: known && known.id !== "growth" ? conditionPath(known) : "" }; }).filter((c) => c.name && c.why && !DRUGS.test(`${c.name} ${c.why} ${c.check}`)).slice(0, 5);
  const short = clip(made?.short, 420);
  if (!short || !causes.length || DRUGS.test(short)) return null;
  return { short, causes, danger: items(made.danger, 4, 120), now: items(made.now, 4, 140), ask: items(made.ask, 4, 140), soon: Math.max(level, Math.min(3, Math.max(0, Math.round(Number(made.soon)) || 0))) };
}
/** What a doctor wrote, or { error }. */
export function readReply(b) {
  const body = withoutContacts(clip(b?.text, 3000)), likely = clip(b?.likely, 120), next = withoutContacts(clip(b?.next, 400)), soon = [0, 1, 2, 3].includes(b?.soon) ? b.soon : 1;
  return body.length < 40 ? { error: "Write at least two sentences, so that the person understands why." } : { body, likely, next, soon };
}
export function readDoctor(b) {
  const d = { name: clip(b?.name, 80), cadre: oneOf(b?.cadre, CADRES), regulator: clip(b?.regulator, 100), reg_no: clip(b?.reg_no, 40), country: /^[A-Z]{2}$/.test(b?.country ?? "") ? b.country : "", workplace: clip(b?.workplace, 120), about: withoutContacts(clip(b?.about, 300)) };
  if (d.name.split(" ").length < 2) return { error: "Write your full name as it stands in the register." };
  if (!d.cadre) return { error: "Choose your profession." };
  if (!d.country) return { error: "Choose the country where you are registered." };
  if (d.regulator.length < 3 || d.reg_no.length < 3) return { error: "Write who registers you, and your registration number." };
  return d;
}
/** Something the person adds later: the words, and how urgent they make it. */
export function readMore(t) {
  const body = withoutContacts(clip(t, 1500)), r = readSigns(body);
  return body.length < 5 ? { error: "Write what changed." } : { body, level: needsHospital(body) ? 3 : r.yes.length ? howSoon(r.yes, r.no).level : 0 };
}
export const askPath = "/ask-a-doctor";
export const askUrl = (id) => `${addressOf(askPath)}?q=${id}`;
