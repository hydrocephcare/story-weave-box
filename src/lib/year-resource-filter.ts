/**
 * PostgREST filter for article summaries. Canonical academic unit IDs are
 * authoritative; year-prefixed categories remain a compatibility path for
 * historical rows that predate unit_id.
 */
export function buildYearResourceFilter(year: string, unitIds: string[] = []): string {
  const ids = unitIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id)).map((id) => id.toLowerCase());
  const clauses = ids.length ? [`unit_id.in.(${ids.join(",")})`] : [];
  clauses.push(`category.like.${year}:%`);
  if (year === "Year 2") clauses.push("category.like.Year 1: Aponeurosis%");
  return clauses.join(",");
}

/** Keep unit scoping relational while retaining exact legacy-category rows. */
export function buildUnitResourceFilter(unitId: string | null, category: string): string {
  return unitId ? `unit_id.eq.${unitId},category.eq.${category}` : `category.eq.${category}`;
}
