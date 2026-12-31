import { neon } from "@neondatabase/serverless";
import { KISWAHILI_CATEGORY, QUESTIONS_CATEGORY, questionsSitemap } from "./_lib/newsPages.js";

export const onRequestGet = async ({ env }) => {
  const xml = (body, status, cache) => new Response(body, { status, headers: { "content-type": "application/xml; charset=utf-8", "cache-control": cache } });
  try {
    const rows = await neon(env.DATABASE_URL)`SELECT slug, category, created_at, cover_image_url, tags FROM public.stories WHERE category IN (${QUESTIONS_CATEGORY}, ${KISWAHILI_CATEGORY}) AND published = true AND deleted_at IS NULL AND slug IS NOT NULL ORDER BY created_at DESC LIMIT 20000`;
    return xml(questionsSitemap(rows), 200, "public, max-age=300, s-maxage=600");
  } catch (error) {
    console.error("[questions-sitemap]", error instanceof Error ? error.message : String(error));
    return xml('<?xml version="1.0" encoding="UTF-8"?><error>Questions sitemap temporarily unavailable</error>', 503, "no-store");
  }
};
