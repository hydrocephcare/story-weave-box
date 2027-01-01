// Where in a country an illness is being reported now, read from our own published reports of the last 60 days. No AI is asked: the rules are in src/health/regions.js.
import { nextDb } from "../_lib/nextData.js";
import { alertsFrom, regionsOf } from "../../src/health/regions.js";
import { countryOf } from "../../src/health/countries.js";
import { placesIn } from "../../src/lib/world.js";

const FRESH = 1800_000, reply = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": status === 200 ? "public, max-age=600" : "no-store" } });
export async function onRequestGet({ request, env, waitUntil }) {
  const id = (new URL(request.url).searchParams.get("country") ?? "").toUpperCase().slice(0, 2), name = countryOf(id).name;
  if (!regionsOf(id)) return reply({ list: [] });
  const cache = globalThis.caches?.default, key = new Request(`https://next-data.ompathstudy.invalid/near-v1-${id}`), kept = await cache?.match(key).catch(() => undefined);
  if (kept && Date.now() - Number(kept.headers.get("x-at") || 0) < FRESH) return reply(await kept.json());
  try {
    const rows = await nextDb(env)`SELECT title, slug, content, created_at, tags FROM public.stories WHERE category = 'Health news' AND published AND deleted_at IS NULL AND created_at > now() - interval '60 days' AND NOT ('section:training' = ANY(tags)) ORDER BY created_at DESC LIMIT 400`;
    const own = rows.filter((r) => { const at = placesIn(r.title).map((p) => p.name); return at.includes(name) || (!at.length && id === "KE" && (r.tags ?? []).includes("section:kenya")); });
    const body = { list: alertsFrom(own, id) }, put = cache?.put(key, new Response(JSON.stringify(body), { headers: { "content-type": "application/json", "cache-control": "public, max-age=86400", "x-at": String(Date.now()) } })).catch(() => undefined);
    if (put && waitUntil) waitUntil(put);
    return reply(body);
  } catch { return kept ? reply(await kept.json()) : reply({ list: [] }, 503); }
}
