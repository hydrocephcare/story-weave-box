// One subject, one page. "Leukaemia" and "leukemia", "adenoma vs carcinoma" and "adenoma versus carcinoma", "Epithelial tissue" and "Epithelial tissues"
// are the same subject, and writing it twice costs readers a good page and the site its free AI allowance.
const SMALL = new Set(["the", "of", "and", "in", "an", "for", "to", "with"]);
const word = (w) => {
  let x = w.replace(/ae|oe/g, "e").replace(/our(s?)$/, "or$1").replace(/^versus$/, "vs").replace(/is(e|ed|ation)$/, "iz$1");
  if (x.length > 4 && x.endsWith("ies")) x = `${x.slice(0, -3)}y`;
  else if (x.length > 4 && x.endsWith("s") && !/(ss|is|us)$/.test(x)) x = x.slice(0, -1);
  return x;
};
/** The same text for every spelling of one subject. */
export const subjectKey = (name) => String(name ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&amp;|&/g, " and ").replace(/\s*\([^)]{2,14}\)\s*$/, "").replace(/['\u2019]s\b/g, "").replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/^\d+ (?=[a-z]{4})/, "").split(" ").filter((w) => !SMALL.has(w)).map(word).join(" ");
/** The one of these pages ({ slug, name }) that is about the same subject under another address, or undefined. */
export const sameSubject = (slug, name, pages) => { const k = new Set([subjectKey(name), subjectKey(slug.replace(/-/g, " "))].filter((x) => x.length > 2)); return pages.find((p) => p.slug !== slug && (k.has(subjectKey(p.name)) || k.has(subjectKey(p.slug.replace(/-/g, " "))))); };
