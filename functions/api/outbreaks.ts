import { WHO_LIST } from "../../src/health/outbreaks.js";
/** WHO's outbreak list from our own cache, renewed every half hour, so that a page never waits for WHO. */
export const onRequestGet = async (): Promise<Response> => {
  const cache = (globalThis as unknown as { caches?: { default?: { match(k: Request): Promise<Response | undefined>; put(k: Request, r: Response): Promise<void> } } }).caches?.default, key = new Request("https://www.ompathstudy.com/api/outbreaks?kept=1");
  const kept = await cache?.match(key).catch(() => undefined);
  if (kept) return kept;
  try {
    const r = await fetch(WHO_LIST, { signal: AbortSignal.timeout(12_000) }); if (!r.ok) throw new Error(String(r.status));
    const list = await r.json(), out = Response.json(list, { headers: { "cache-control": "public, max-age=600, s-maxage=1800" } });
    await cache?.put(key, out.clone()).catch(() => undefined);
    return out;
  } catch { return Response.json({ value: [] }, { status: 503, headers: { "cache-control": "no-store" } }); }
};
