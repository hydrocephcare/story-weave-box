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

export const siteRpc = <T = any>(name: "category_counts" | "exam_catalog") => get<T>(new URLSearchParams({ rpc: name }).toString());
