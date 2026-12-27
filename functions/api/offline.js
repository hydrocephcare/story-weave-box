import { neon } from "@neondatabase/serverless";

// One study year in a few large pieces, for the phone app to keep: about twenty requests instead of one for every note and question set.
// Only what any visitor can already open: published, not deleted, not behind a password, not one student's own deck.
const PAGE = 40;
const FRESH = 6 * 3600;
const KINDS = {
  articles: {
    columns: `id,title,content,created_at,updated_at,published,category,is_raw,meta_title,meta_description,og_image_url,slug,html_embed,tags,featured_image,reading_time_minutes,toc_enabled,comments_enabled,university,school,lecturer,exam_type,exam_year,unit,content_kind,source_type,CASE WHEN length(content) < 500 THEN original_notes END AS original_notes`,
    where: "AND password_protected IS NOT TRUE",
  },
  mcq_sets: { columns: "id,title,slug,category,questions,exam_year,source_type,created_at,owner_id", where: "AND owner_id IS NULL" },
  flashcard_sets: { columns: "id,title,cards,created_at,updated_at,published,category,is_raw,slug,source_type,owner_id", where: "AND owner_id IS NULL" },
};
const json = (body, status, cache) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache } });

export async function onRequestGet({ request }) {
  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") || "", year = searchParams.get("year") || "", page = searchParams.get("page") || "0";
  if (!Object.hasOwn(KINDS, kind) || !/^[1-6]$/.test(year) || !/^\d{1,2}$/.test(page)) return json({ error: "Bad request." }, 400, "no-store");
  const cache = caches.default;
  const key = new Request(`https://offline.ompathstudy.invalid/v2/${year}/${kind}/${Number(page)}`);
  const saved = await cache.match(key);
  if (saved) return saved;
  try {
    const url = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
    if (!url) throw new Error("Database is not configured.");
    const { columns, where } = KINDS[kind];
    const rows = await neon(url).query(`SELECT ${columns} FROM public.${kind} WHERE published AND deleted_at IS NULL AND category LIKE $1 ${where} ORDER BY id LIMIT ${PAGE + 1} OFFSET ${Number(page) * PAGE}`, [`%Year ${year}%`]);
    const answer = json({ rows: rows.slice(0, PAGE), more: rows.length > PAGE }, 200, `public, max-age=${FRESH}`);
    await cache.put(key, answer.clone());
    return answer;
  } catch {
    return json({ error: "Unavailable." }, 503, "no-store");
  }
}
