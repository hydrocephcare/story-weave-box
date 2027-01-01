// Public catalogue reads through our own SQL endpoint (see functions/api/site-data.js). The Neon Data API is the
// fallback, because it is the part of the stack that keeps answering 504 while the database itself is fine.
async function get<T>(query: string): Promise<T[] | null> {
  try {
    const response = await fetch(`/api/site-data?${query}`, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) return null;
    const body = await response.json();
    return Array.isArray(body?.rows) ? (body.rows as T[]) : null;
  } catch {
    return null;
  }
}

export const siteRows = <T = any>(table: string, columns: string, order = "created_at", limit = 1800, extra: Record<string, string> = {}) =>
  get<T>(new URLSearchParams({ table, columns, order, limit: String(limit), ...extra }).toString());

const shared = new Map<string, { at: number; rows: Promise<unknown[] | null> }>();
/** The list pages, the bell and the exam hall ask for the same catalogue: one download serves them all for five minutes. */
export const siteRpc = <T = any>(name: "category_counts" | "exam_catalog" | "exam_kinds"): Promise<T[] | null> => {
  const held = shared.get(name);
  if (held && Date.now() - held.at < 5 * 60_000) return held.rows as Promise<T[] | null>;
  const rows = get<T>(new URLSearchParams({ rpc: name }).toString());
  shared.set(name, { at: Date.now(), rows });
  void rows.then((r) => { if (!r) shared.delete(name); });
  return rows;
};
