// A photo of a prescription or of a doctor's notes is read twice, by two readers that do not see each other's answer. This file compares the two, checks the
// names against the medicines we know and turns the shorthand into plain words. What the two readers do not agree on is never shown as certain.
import { drugPage } from "./drugLink.js";
import { MED_FACTS } from "./medFacts.js";
import { MEDICINES, knownDanger } from "./medicines.js";
import { decode, lengthOf, meaningOf, pregnanciesOf, timesOf } from "./shorthand.js";

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const low = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const list = (v, n) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === "object").slice(0, n);
/** How many letters differ between two words. */
export function apart(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let before = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const was = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, before + (a[i - 1] === b[j - 1] ? 0 : 1)); before = was; } }
  return row[b.length];
}
const NAMES = new Map(); // every name and brand we know, and its medicine
for (const m of MEDICINES) for (const w of [m.name, m.us, ...String(MED_FACTS[m.slug]?.brands ?? "").split(",")]) if (low(w) && !NAMES.has(low(w))) NAMES.set(low(w), m);
/** The medicine of our list with this name or brand, or null. */
export const medicineCalled = (...names) => { for (const n of names) { const m = NAMES.get(low(n)); if (m) return m; } return null; };

// names that are mistaken for each other on paper, from the lists of safety organisations
const ALIKE = [["amaryl", "reminyl"], ["glimepiride", "galantamine"], ["losec", "lasix"], ["hydralazine", "hydroxyzine"], ["prednisone", "prednisolone"], ["celebrex", "celexa"], ["metformin", "metronidazole"], ["chlorpromazine", "chlorpropamide"], ["clonazepam", "clonidine"], ["carbimazole", "carbamazepine"], ["cefuroxime", "cefotaxime"], ["amlodipine", "amiloride"], ["tramadol", "trazodone"], ["plendil", "isordil"], ["hydrochlorothiazide", "hydrocortisone"], ["glibenclamide", "gliclazide"], ["azathioprine", "azithromycin"], ["methotrexate", "metolazone"], ["lamotrigine", "lamivudine"], ["quinine", "quinidine"], ["losartan", "valsartan"], ["erythromycin", "azithromycin"], ["fluoxetine", "fluconazole"], ["propranolol", "prednisolone"], ["atenolol", "timolol"], ["digoxin", "doxepin"], ["cetirizine", "cinnarizine"]];
const alike = (name) => { const n = low(name), p = ALIKE.find((x) => x.includes(n)); return p ? p.find((x) => x !== n) : ""; };

const strength = (s) => low(String(s ?? "").replace(/(\d)\s+(?=[a-z])/gi, "$1")).replace(/\bmgs\b/, "mg").replace(/(\d)\s?(?:mcg|ug)\b/, "$1mcg");
const numberIn = (s) => (String(s ?? "").match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(",", "."))).join("/");
const sameName = (a, b) => {
  const A = medicineCalled(a.name, a.brand), B = medicineCalled(b.name, b.brand);
  if (A && B) return A === B;
  return [a.name, a.brand].filter(Boolean).some((x) => [b.name, b.brand].filter(Boolean).some((y) => { const p = low(x), q = low(y); return p === q || (Math.min(p.length, q.length) > 5 && apart(p, q) <= 1); }));
};
const near = (a, b) => [a.name, a.brand, a.written].filter(Boolean).some((x) => [b.name, b.brand, b.written].filter(Boolean).some((y) => { const p = low(x).split(" ")[0], q = low(y).split(" ")[0]; return p.length > 3 && q.length > 3 && (p[0] === q[0] || apart(p, q) <= 3) && apart(p, q) <= Math.ceil(Math.max(p.length, q.length) / 2); }));
const pick = (m) => ({ written: clip(m.written, 120), name: clip(m.name, 60), brand: clip(m.brand, 40), strength: clip(m.strength, 30), form: clip(m.form, 24), amount: clip(m.amount, 40), times: clip(m.times_written, 40), days: clip(m.days_written, 30), route: clip(m.route_written, 20), use: clip(m.for, 140), sure: m.sure !== false });

function medicine(a, b, two) {
  const known = medicineCalled(a.name, a.brand, b?.name, b?.brand), name = known?.name ?? (a.name || a.brand || a.written), check = [];
  let sure = a.sure && Boolean(b) && b.sure;
  if (two && !b) check.push("Only one of our two readings found this line.");
  if (b && !sameName(a, b)) { sure = false; check.push(`The name could also be ${b.name || b.brand || b.written}.`); }
  if (b && numberIn(a.strength) !== numberIn(b.strength)) { sure = false; check.push(a.strength && b.strength ? `The strength could be ${a.strength} or ${b.strength}.` : "The strength is not clear."); }
  const ta = timesOf(`${a.amount && /x\s?\d/i.test(a.amount) ? a.amount : ""} ${a.times}`), tb = b && timesOf(`${b.amount && /x\s?\d/i.test(b.amount) ? b.amount : ""} ${b.times}`);
  if (b && (ta || tb) && ta?.perDay !== tb?.perDay) { sure = false; check.push(ta && tb ? `How often could be "${a.times}" or "${b.times}".` : "How often to take it is not clear."); }
  if (b && a.days && b.days && lengthOf(a.days) !== lengthOf(b.days)) { sure = false; check.push(`The number of days could be "${a.days}" or "${b.days}".`); }
  const page = known ? { to: `/medicines/${known.slug}`, name: known.name } : drugPage(name);
  if (!page) { sure = false; check.push("This name is not in our list of medicines, so compare it with the pack."); }
  if (!a.strength && !check.some((c) => /strength/.test(c))) check.push("No strength is written. Ask which one to buy.");
  if (!ta && !check.some((c) => /How often/.test(c))) check.push(a.times ? `"${a.times}" is not a usual way to write how often. Ask what it means.` : "How often to take it is not written. Ask before you take it.");
  const other = alike(known?.name ?? name) || alike(a.brand);
  if (!sure && other) check.push(`On paper this name is often mistaken for ${other.replace(/^./, (c) => c.toUpperCase())}.`);
  const agreed = (x) => !check.some((c) => x.test(c));
  return {
    name, brand: a.brand && low(a.brand) !== low(name) ? a.brand : "", written: a.written, form: a.form, sure, check,
    strength: agreed(/strength could|strength is not clear/) ? a.strength : "", amount: a.amount, route: meaningOf(a.route, "How it is given")?.full ?? "",
    times: agreed(/How often (?:could|to take it is not clear)/) ? ta?.text ?? "" : "", slots: agreed(/How often (?:could|to take it is not clear)/) ? ta?.slots ?? null : null, days: agreed(/number of days/) ? lengthOf(a.days) : "",
    use: known?.use ?? a.use, ours: Boolean(known), to: page?.to ?? "", slug: known?.slug ?? "",
  };
}

/** Lines of the paper with their meaning. A meaning that our own shorthand list knows replaces the one of the reader. */
const lines = (a, b, n) => {
  const other = list(b, 30).map((x) => low(x.written)), out = [], seen = new Set();
  for (const x of list(a, n)) {
    const written = clip(x.written, 160), plain = clip(x.plain, 320); if (!written || seen.has(low(written))) continue; seen.add(low(written));
    const births = pregnanciesOf(written), code = meaningOf(written);
    const seenTwice = other.some((o) => o && (o.includes(low(written)) || low(written).includes(o) || apart(o.slice(0, 60), low(written).slice(0, 60)) <= Math.max(2, Math.floor(written.length / 5))));
    out.push({ written, name: clip(x.name, 80), plain: births ? `${births}.` : plain || code?.plain || "", sure: x.sure !== false && (!other.length || seenTwice) });
  }
  return out;
};

const KINDS = { prescription: "Prescription", notes: "Doctor's notes", lab: "Laboratory report", pack: "Medicine pack", other: "Something else" };
/** One safe answer from one or two readings. `null` when nothing readable came back. */
export function mergeReads(first, second) {
  const reads = [first, second].filter((r) => r && typeof r === "object" && r.readable !== false);
  if (!reads.length) return null;
  const size = (r) => list(r.medicines, 20).length * 2 + list(r.conditions, 20).length + list(r.findings, 40).length + list(r.plan, 20).length;
  const [a, b] = reads.length === 2 && size(reads[1]) > size(reads[0]) * 1.5 ? [reads[1], reads[0]] : reads, two = Boolean(b);
  const A = list(a.medicines, 20).map(pick).filter((m) => m.name || m.written), B = list(b?.medicines, 20).map(pick).filter((m) => m.name || m.written), used = new Set();
  const match = (m, same) => { const i = B.findIndex((x, k) => !used.has(k) && same(m, x)); if (i >= 0) used.add(i); return i >= 0 ? B[i] : null; };
  const exact = A.map((m) => match(m, sameName)), medicines = A.map((m, i) => medicine(m, exact[i] ?? match(m, near), two));
  B.forEach((m, i) => { if (!used.has(i)) medicines.push(medicine(m, null, true)); });
  const mine = [...new Set(medicines.filter((m) => m.slug && m.sure).map((m) => m.slug))].map((s) => MEDICINES.find((m) => m.slug === s));
  const clashes = mine.flatMap((x, i) => mine.slice(i + 1).map((y) => ({ a: x.name, b: y.name, why: knownDanger(x, y) }))).filter((c) => c.why);
  const conditions = lines(a.conditions, b?.conditions, 10), findings = lines(a.findings, b?.findings, 24), plan = lines(a.plan, b?.plan, 12);
  if (!medicines.length && !conditions.length && !findings.length && !plan.length) return null;
  const text = (Array.isArray(a.lines) ? a.lines : []).map((l) => clip(l, 200)).filter(Boolean).slice(0, 60);
  return {
    kind: KINDS[a.kind] ? a.kind : "other", label: KINDS[a.kind] ?? KINDS.other, twice: two, summary: clip(a.summary, 900), medicines, clashes, conditions, findings, plan, lines: text,
    shorthand: decode(text.join("\n")).slice(0, 30), unclear: medicines.filter((m) => !m.sure).length + [...conditions, ...findings, ...plan].filter((x) => !x.sure).length,
  };
}
/** The result in words, to send to somebody or to read at the pharmacy. */
export function inWords(r) {
  const m = (x) => `${x.name}${x.strength ? ` ${x.strength}` : ""}: ${[x.times || "ask how often", x.days, x.use && `used for ${x.use.charAt(0).toLowerCase()}${x.use.slice(1)}`].filter(Boolean).join(". ")}.${x.sure ? "" : " CHECK WITH THE PHARMACIST."}`;
  return [r.summary, r.medicines.length ? `Medicines\n${r.medicines.map((x) => `- ${m(x)}`).join("\n")}` : "", r.conditions.length ? `Illness\n${r.conditions.map((c) => `- ${c.name || c.written}: ${c.plain}`).join("\n")}` : "", r.plan.length ? `What happens next\n${r.plan.map((c) => `- ${c.plain || c.written}`).join("\n")}` : ""].filter(Boolean).join("\n\n");
}
