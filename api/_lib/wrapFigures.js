const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const day = (d) => { const x = new Date(new Date(d).getTime() + 3 * 3_600_000); return `${x.getUTCDate()} ${FULL[x.getUTCMonth()]}`; };
const clean = (t) => String(t).replace(/\s+(?:\u2014|-)\s+(?:Notes|Revision Guide)$/i, "").trim();

/** The figures of one year for the Wrap film, counted from what is published now. */
export async function wrapFigures(db, year) {
  const from = `${year}-01-01T00:00:00+03:00`, to = `${year + 1}-01-01T00:00:00+03:00`;
  const [notes, first, sets, byMonth, rest, story] = await Promise.all([
    db`SELECT extract(month from created_at AT TIME ZONE 'Africa/Nairobi')::int m, count(*)::int n FROM public.articles WHERE published AND deleted_at IS NULL AND created_at >= ${from} AND created_at < ${to} GROUP BY 1 ORDER BY 1`,
    db`SELECT title, created_at FROM public.articles WHERE published AND deleted_at IS NULL AND created_at >= ${from} AND created_at < ${to} ORDER BY created_at LIMIT 1`,
    db`SELECT substring(category from '^Year [1-6]') y, count(*)::int sets, sum(CASE WHEN jsonb_typeof(questions)='array' THEN jsonb_array_length(questions) ELSE 0 END)::int q FROM public.mcq_sets WHERE published AND deleted_at IS NULL AND created_at < ${to} GROUP BY 1 ORDER BY 1`,
    db`SELECT extract(month from created_at AT TIME ZONE 'Africa/Nairobi')::int m, sum(CASE WHEN jsonb_typeof(questions)='array' THEN jsonb_array_length(questions) ELSE 0 END)::int q FROM public.mcq_sets WHERE published AND deleted_at IS NULL AND created_at >= ${from} AND created_at < ${to} GROUP BY 1 ORDER BY 2 DESC LIMIT 1`,
    db`SELECT (SELECT count(*)::int FROM public.flashcard_sets WHERE published AND deleted_at IS NULL) decks, (SELECT count(*)::int FROM public.essays WHERE published AND deleted_at IS NULL) essays, (SELECT count(*)::int FROM public.stories WHERE published AND deleted_at IS NULL AND category = 'Health news' AND created_at >= ${from} AND created_at < ${to}) news`,
    db`SELECT created_at FROM public.stories WHERE published AND deleted_at IS NULL AND category NOT IN ('Health news', 'Health questions', 'Maswali ya afya') AND created_at >= ${from} AND created_at < ${to} ORDER BY created_at LIMIT 1`,
  ]);
  if (!first[0]) return { year, notes: 0 };
  const busiest = [...notes].sort((a, b) => b.n - a.n)[0], n = (x) => x.toLocaleString("en-GB");
  const best = sets.filter((s) => s.y).sort((a, b) => b.q - a.q).slice(0, 4).sort((a, b) => a.y.localeCompare(b.y));
  const moments = [
    [new Date(first[0].created_at).getTime(), day(first[0].created_at), "The first note of the year"],
    story[0] && [new Date(story[0].created_at).getTime(), day(story[0].created_at), "The first student story of the year"],
    [Date.UTC(year, busiest.m - 1, 15), FULL[busiest.m - 1], `${n(busiest.n)} notes added in one month`],
    byMonth[0] && [Date.UTC(year, byMonth[0].m - 1, 20), FULL[byMonth[0].m - 1], `${n(byMonth[0].q)} questions added in one month`],
    rest[0].news > 0 && [Date.UTC(year, 11, 28), "December", `${n(rest[0].news)} health reports by the end of the year`],
  ].filter(Boolean).sort((a, b) => a[0] - b[0]).map(([, a, b]) => [a, b]);
  return {
    year, began: { date: `${day(first[0].created_at)} ${year}`, line: "The year began with this note.", note: clean(first[0].title), first: false },
    notes: notes.reduce((s, r) => s + r.n, 0), months: Object.fromEntries(notes.map((r) => [MON[r.m - 1], r.n])),
    questions: sets.reduce((s, r) => s + r.q, 0), sets: sets.reduce((s, r) => s + r.sets, 0), byYear: Object.fromEntries(best.map((s) => [s.y, s.q])),
    decks: rest[0].decks, essays: rest[0].essays, moments,
  };
}
