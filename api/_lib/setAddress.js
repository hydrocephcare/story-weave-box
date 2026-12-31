// The address of a new question set, exam or card deck. The site cuts a tail of six to twelve hex characters off every address, so two sets with the same
// name and only such a tail between them ended up at one address, and one of them could never be opened. The tail made here starts with an x and stays.
const DATE = /-(?:\d{1,2}-[a-z]+|[a-z]+-\d{1,2})-20\d\d$/;
export function setAddress(title, id, most = 70) {
  const plain = String(title || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "study-set";
  // a long name loses its middle, never the date that tells two weekly papers apart
  const date = DATE.exec(plain)?.[0] ?? "", name = plain.slice(0, plain.length - date.length);
  const cut = name.length + date.length <= most ? name : name.slice(0, most - date.length).replace(/-[^-]*$/, "");
  return `${cut}${date}-x${String(id).replace(/[^0-9a-f]/gi, "").toLowerCase().slice(0, 5)}`;
}
/** A second set of the same name in the same year is called "Malaria Set 2" in search results, so that no two pages have one title. */
export async function numberTitle(db, table, slug, title, category) {
  if (!["mcq_sets", "flashcard_sets"].includes(table)) throw new Error("Unknown table.");
  await db.query(`UPDATE public.${table} s SET meta_title = $4 || ' Set ' || c.n FROM (SELECT count(*) AS n FROM public.${table} x WHERE x.deleted_at IS NULL AND x.published = true AND lower(x.title) = lower($2) AND left(x.category, 6) = left($3, 6)) c WHERE s.slug = $1 AND c.n > 1`, [slug, title, category, title.replace(/:\s*(?:MCQs|Flashcards)$/i, "")]).catch(() => undefined);
}
