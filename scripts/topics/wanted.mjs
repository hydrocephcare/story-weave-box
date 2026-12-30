// Orders the topics by what people look up: searches on the site count most, then openings of the page, then how often the world reads about it (demand.mjs).
export const plainName = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const ASKS = /\b(mcqs?|questions?|answers?|notes?|papers?|exams?|cats?|pdf|quiz|flashcards?|essays?|past|year|sem(ester)?|treatment|symptoms?|causes?|signs?|diagnosis|management|definition|what|is|are|of|the|in|and|for|how|to)\b/g;
/** What a search is about, without the words that say what is wanted of it: "malaria mcqs" is malaria. */
export const subjectOf = (query) => { const q = plainName(query); return q.replace(ASKS, " ").replace(/\s+/g, " ").trim() || q; };

/** { score: Map(slug, number), missing: [{ slug, name, n }] } where missing are searches that no topic answers. */
export function wantedTopics(index, { views = [], searches = [] } = {}, world = {}) {
  const byName = new Map(), score = new Map(), add = (s, n) => score.set(s, (score.get(s) ?? 0) + n);
  for (const t of index) for (const n of [t.n, t.s, ...(Array.isArray(t.a) ? t.a : [])]) { const k = plainName(n); if (k.length > 2 && !byName.has(k)) byName.set(k, t.s); }
  for (const t of index) add(t.s, Math.log10(1 + (Number(world[t.s]) || 0)));
  for (const v of views) if (score.has(v.slug)) add(v.slug, 2 * Math.log2(1 + Number(v.n)));
  const missing = [];
  for (const q of searches) {
    const name = subjectOf(q.query), slug = byName.get(plainName(q.query)) ?? byName.get(name);
    if (slug) { add(slug, 10 + 5 * Math.log2(1 + Number(q.n))); continue; }
    // a new page only for a name (letters, one to four words) that found nothing; the writer itself refuses what is not medicine
    if (Number(q.nothing) > 0 && /^[a-z]{3,}( [a-z]{2,}){0,3}$/.test(name) && name.length >= 5 && name.length <= 50) missing.push({ slug: name.replace(/ /g, "-"), name: name.replace(/\b[a-z]/g, (c) => c.toUpperCase()), n: Number(q.n) });
  }
  return { score, missing: [...new Map(missing.sort((a, b) => b.n - a.n).map((m) => [m.slug, m])).values()] };
}
