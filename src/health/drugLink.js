// One medicine, two pages: plain words and the interaction check on the health site, the drug card and its questions in the pharmacology library.
// This file knows which card belongs to which medicine, so that neither side writes again what the other already has.
import DRUGS from "../data/drugIndex.json" with { type: "json" };
import { MEDICINES } from "./medicines.js";

const low = (s) => String(s).toLowerCase().trim();
// a card about one drug wins over a card about a pair
const BY_NAME = new Map();
for (const d of [...DRUGS].sort((a, b) => a.terms.length - b.terms.length)) for (const w of [d.name, d.id, ...d.terms]) if (!BY_NAME.has(low(w))) BY_NAME.set(low(w), d.id);
/** The id of the drug card of a medicine, or "". */
export const cardOf = (m) => BY_NAME.get(low(m.name)) ?? BY_NAME.get(low(m.us)) ?? "";
const PLAIN = new Map(); for (const m of MEDICINES) { const id = cardOf(m); if (id && !PLAIN.has(id)) PLAIN.set(id, m); }
/** The medicine in plain words that belongs to a drug card, or undefined. */
export const plainOf = (id) => PLAIN.get(id);
/** The page that already covers this drug name: { to, name } or null. */
export function drugPage(name) {
  const n = low(name), m = MEDICINES.find((x) => low(x.name) === n || low(x.us) === n || x.slug === n.replace(/ /g, "-"));
  if (m) return { to: `/medicines/${m.slug}`, name: m.name };
  const d = DRUGS.find((x) => low(x.name) === n || x.terms.length === 1 && low(x.terms[0]) === n);
  return d ? { to: `/pharmacology/drug/${d.id}?card=1`, name: d.name } : null;
}
