/**
 * Build the PostgREST OR expression used by year-scoped article queries.
 * Academic-unit ownership is authoritative; category prefixes remain a
 * compatibility fallback for legacy articles that have no unit_id.
 */
export function buildYearResourceFilter(year: string, unitIds: string[] = []): string {
  const filters = unitIds
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id))
    .map((id) => id.toLowerCase());
  const clauses = filters.length ? [`unit_id.in.(${filters.join(",")})`] : [];
  clauses.push(`category.like.${year}:%`);
  if (year === "Year 2") clauses.push("category.like.Year 1: Aponeurosis%");
  return clauses.join(",");
}

/**
 * Global search also indexes explicitly year-labelled weekly and spot exam
 * banks. Some historical exam sets predate unit_id links, so preserve their
 * year prefix as a fallback without assigning them to a guessed unit.
 */
export function buildGlobalSearchYearFilter(year: string, unitIds: string[] = []): string {
  return [
    buildYearResourceFilter(year, unitIds),
    `category.ilike.Weekly Exam: ${year}:%`,
    `category.ilike.Spot Exam: ${year}:%`,
  ].join(",");
}
