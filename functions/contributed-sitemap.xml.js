import { neon } from "@neondatabase/serverless";
import { HEALTH_COURSES } from "../src/lib/courses.js";

// New study pages plus every contributed past paper, so each one can be found in search.
const SITE = "https://www.ompathstudy.com";
const PAGES = [...HEALTH_COURSES.map((c) => `/course/${c.slug}`), "/exam-revision", "/contribute", "/anki-card-maker", "/anki-card-maker/blog", "/anki-for-medical-students"];
const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function onRequest() {
  let papers = [];
  try {
    const url = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
    if (url) papers = await neon(url)`SELECT slug, created_at FROM public.contributed_papers WHERE status = 'published' ORDER BY created_at DESC LIMIT 5000`;
  } catch { /* the table appears with the first contribution */ }
  const rows = [
    ...PAGES.map((p) => `<url><loc>${SITE}${p}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`),
    ...papers.map((r) => `<url><loc>${SITE}/contributed/${esc(r.slug)}</loc><lastmod>${new Date(r.created_at).toISOString()}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>`),
  ].join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows}</urlset>`, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=600, s-maxage=900" },
  });
}
