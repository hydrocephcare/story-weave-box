import { neon } from "@neondatabase/serverless";
import { siteFeed } from "./_lib/siteFeed.js";

const send = (body, status, cache) => new Response(body, { status, headers: { "content-type": "application/atom+xml; charset=utf-8", "cache-control": cache } });

export const onRequestGet = async ({ env }) => {
  try {
    const sql = neon(env.DATABASE_URL);
    const [stories, topics, mcqs] = await Promise.all([
      sql`SELECT CASE category WHEN 'Health news' THEN '/news/' WHEN 'Health questions' THEN '/questions/' WHEN 'Maswali ya afya' THEN '/maswali/' ELSE '/stories/' END || slug AS path, title, meta_description AS summary, created_at AS at
        FROM public.stories WHERE published = true AND deleted_at IS NULL AND password_protected = false AND slug IS NOT NULL
        AND (scheduled_at IS NULL OR scheduled_at <= now()) ORDER BY created_at DESC LIMIT 60`,
      // a topic page is written out with the next build of the site, so it is listed two hours after it was checked
      sql`SELECT '/topic/' || slug AS path, name AS title, content->>'summary' AS summary, ai_reviewed_at AS at
        FROM public.topic_pages WHERE status = 'published' AND ai_review_status = 'passed' AND ai_reviewed_at < now() - interval '2 hours'
        ORDER BY ai_reviewed_at DESC LIMIT 80`,
      sql`SELECT '/mcqs/' || regexp_replace(lower(slug), '-[0-9a-f]{6,12}$', '') AS path, title, meta_description AS summary, created_at AS at
        FROM public.mcq_sets WHERE published = true AND deleted_at IS NULL AND coalesce(password_protected, false) = false AND slug IS NOT NULL
        AND (scheduled_at IS NULL OR scheduled_at <= now()) ORDER BY created_at DESC LIMIT 40`,
    ]);
    return send(siteFeed([...stories, ...topics, ...mcqs]), 200, "public, max-age=120, s-maxage=120");
  } catch (error) {
    console.error("[feed]", error instanceof Error ? error.message : String(error));
    return new Response("Feed temporarily unavailable", { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }
};
