// Which reports a reader in a country is shown by default. Their own country comes first. From elsewhere they get what matters to anyone: research, new
// treatments, WHO and outbreaks. A local story from another country stays one tap away, under that country.
import { placesIn } from "./world.js";

const EVENT = ["kenya", "africa", "world"];
const RESEARCH = /\b(stud(y|ies)|trials?|researchers?|research|scientists?|treatments?|therap(y|ies)|vaccines?|vaccination|inhibitors?|new (way|drug|test|pill)|breakthrough|risk|linked to|discover\w*|world health|WHO|global|approv(es|ed|al)|FDA|eliminat\w+|genes?|AI)\b/;
const SPREAD = /\b(outbreaks?|ebola|marburg|mpox|cholera|measles|polio|mers|nipah|yellow fever|dengue|chikungunya|zika|bird flu|H\dN\d|rift valley|hantavirus|lassa|meningitis|plague|epidemic|pandemic)\b/i;
// what happened to one person, or in one town, is news for the people who live there
const LOCAL = /\b(woman|man|boy|girl|mother|father|couple|family|stampede|police|court|arrest\w*|prison|car|sues?|lawsuit|mayor|strike|salar(y|ies)|arrears|traveled|travelled|slums?|disco)\b|\b\d+[\s\u2011-]?year[\s\u2011-]?old\b/i;

const from = (n) => (n.info.section === "kenya" && !placesIn(n.title).length ? ["Kenya"] : placesIn(n.title).map((p) => p.name));
/** 0: about the reader's country. 1: matters anywhere. 2: a local story from another country. Without a country every story is for everyone. */
export function nearness(n, country) {
  if (!EVENT.includes(n.info.section)) return 1;
  if (country && from(n).includes(country)) return 0;
  const t = n.title; if (LOCAL.test(t)) return 2;
  return RESEARCH.test(t) || SPREAD.test(t) ? 1 : 2;
}
/** The list a reader sees first. It is never left nearly empty: when little remains, the other stories follow. */
export function forReader(list, country, least = 6) {
  const near = list.filter((n) => nearness(n, country) < 2);
  return near.length >= Math.min(least, list.length) ? near : [...near, ...list.filter((n) => nearness(n, country) === 2)];
}
