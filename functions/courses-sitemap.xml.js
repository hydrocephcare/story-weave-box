import { addressOf } from "../src/lib/hosts.js";

// The front of the courses site. The papers of each course have a sitemap of their own; the health courses are on the main site (contributed-sitemap.xml).
export const onRequest = () => new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${addressOf("/courses")}</loc></url></urlset>`, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
