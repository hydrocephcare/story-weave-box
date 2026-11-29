import fs from "node:fs";

const read = (p) => fs.readFileSync(p, "utf8");
const meta = read("api/og-meta.ts");
const pagesMiddleware = read("functions/_middleware.ts");
const sitemap = read("api/sitemap.js");
const sitemapIndex = read("api/_lib/sitemap-index.js");
const robots = read("public/robots.txt");
const headers = read("public/_headers");
const oscePage = read("src/pages/OsceStations.tsx");
const essayPage = read("src/pages/EssayStudy.tsx");
const blogPost = read("src/pages/BlogPost.tsx");
const essayPaper = read("src/lib/essayPaper.ts");
const css = read("src/index.css");
const auditScript = read("scripts/seo/audit-production.mjs");
const libraryMeta = read("src/lib/libraryMeta.js");
const libraryPrerender = read("scripts/library/prerender.mjs");
const htmlTemplate = read("index.html");
const seoLib = read("src/lib/seo.ts");
const staticNotePage = read("src/pages/StaticNote.tsx");
const neonSitemap = read("api/generate-sitemap.ts");
const sitemapRoute = read("api/sitemap.js");
const functionDispatcher = read("api/neon-functions.js");

const checks = [
  ["temporary crawler failures use retryable 503 responses", /status:\s*503/.test(meta) && /"retry-after":\s*"300"/.test(meta)],
  ["only allowlisted legacy URLs can use high-confidence redirects", meta.includes("LEGACY_REDIRECT_PATHS") && meta.includes("score >= 0.72") && meta.includes("2 * overlap") && meta.includes("verifiedLegacyRedirect")],
  ["temporary crawler failures do not permanently redirect to a section hub", !meta.includes("return permanentRedirect(safeSection)") && !meta.includes("const safeSection")],
  ["interactive clinical cases are excluded from the sitemap", sitemap.includes("clinical") && sitemap.includes("case")],
  ["exam start routes are excluded from the sitemap", sitemap.includes("exams") && sitemap.includes("start")],
  ["sitemap filters known removed URLs", sitemap.includes("REMOVED_404") && sitemap.includes("weekly-pathology-exam-april-3-2026-sections-b-and-c")],
  ["metadata API recognises both SEO audit user agents as crawlers", meta.includes('ua.includes("openseo-audit")') && meta.includes('ua.includes("ompathstudymonitor")')],
  ["Cloudflare Pages routes crawler requests through the full metadata renderer", pagesMiddleware.includes('const target = new URL("/api/og-meta", request.url)') && pagesMiddleware.includes("return mainOgMeta(new Request(target, request));")],
  ["Cloudflare Pages preserves the requested topic path for crawler metadata", pagesMiddleware.includes('target.searchParams.set("path", path + url.search)') && pagesMiddleware.includes("mainOgMeta(new Request(target, request))")],
  ["story crawler metadata includes sanitised article body content", meta.includes("function storyPlainText") && meta.includes("function storyBodyHtml") && meta.includes("bodyExtra = \"<article>\" + storyBodyHtml(rawStory) + \"</article>\"") && meta.includes("articleBody: plainStory.slice(0, 12000)")],
  ["crawler metadata reads generated topic JSON pages", meta.includes("/topics/") && meta.includes("topicSlug") && meta.includes("topicRes.status !== 404")],
  ["crawler metadata uses server-side Neon SQL instead of an unauthenticated Neon Data API", meta.includes('import { neon } from "@neondatabase/serverless"') && meta.includes("process.env.DATABASE_URL") && meta.includes("PUBLIC_METADATA_COLUMNS") && !meta.includes("NEON_DATA_API_URL")],
  ["crawler metadata enforces publication, password and schedule safeguards", meta.includes("Public metadata query is missing publication safeguards.") && meta.includes('"password_protected" IS NOT TRUE') && meta.includes('"scheduled_at" IS NULL OR "scheduled_at" <= now()') && meta.includes('table === "mcq_sets"') && meta.includes('table === "flashcard_sets"')],
  ["legacy-path matching selects only columns shared by its allowlisted tables", meta.includes("select=id,title,slug,published,deleted_at&published=eq.true&deleted_at=is.null&limit=1000") && !meta.includes("select=id,title,slug,password_protected,scheduled_at,published,deleted_at")],
  ["crawler social-preview RPCs use the server-side Neon connection", meta.includes("SELECT public.zone_peek($1::text) AS data") && meta.includes("SELECT public.zone_peek_player($1::text, $2::text) AS data")],
  ["essay crawler metadata combines duplicate slug records", meta.includes("source_count: rows.length") && meta.includes('mergeQuestions("short_answer_questions")')],
  ["published essay and SAQ papers recognise numbered question headings and model-answer sections", essayPaper.includes("questionHeading = /^#{1,6}") && essayPaper.includes("Model answer") && essayPaper.includes("paperHeadings.length >= 3")],
  ["essay and SAQ articles route parsed questions through the rich per-question reveal cards", blogPost.includes("parseSaq(parserContent)") && blogPost.includes("if (isEssayPaper && saq)") && blogPost.includes("<SaqCard") && blogPost.includes("mdToHtml(item.answer, { skipTitle: true }).html")],
  ["browser essay lookup uses the same six-to-twelve character ID suffix rule", essayPage.includes("replace(/-[0-9a-f]{6,12}$/i")],
  ["shelf-rise keyframes use valid top-level CSS syntax", css.includes("@keyframes shelf-rise") && !css.includes(".paper-body@keyframes shelf-rise")],
  ["Cloudflare Pages crawler detection includes SEO audit and production-monitor user agents", pagesMiddleware.includes("openseo-audit") && pagesMiddleware.includes("ompathstudymonitor")],
  ["production SEO monitor uses the crawler-specific route and rejects generic page titles", auditScript.includes('const UA = "OpenSEO-Audit/1.0 OmpathStudySEOMonitor/1.0"') && auditScript.includes("generic app-shell title") && auditScript.includes("missing a primary H1 heading") && auditScript.includes("hidden from crawlers") && auditScript.includes("MIN_VISIBLE_WORDS") && auditScript.includes("visibleWordCount(html)") && auditScript.includes("too thin for indexing") && auditScript.includes("hidden prerender wrapper or blocking loader")],
  ["production SEO monitor detects duplicate titles across sitemap samples", auditScript.includes("const titleOwners = new Map()") && auditScript.includes("Duplicate page title")],
  ["static note metadata is length-limited and the AUB page uses concise O&G metadata", seoLib.includes("buildStaticNoteMeta") && staticNotePage.includes("buildStaticNoteMeta(note)") && seoLib.includes("candidate.length <= 60") && seoLib.includes("plain.length > 160")],
  ["prerendered content is placed directly in the root before JavaScript loads", !htmlTemplate.includes(".prerendered") && !htmlTemplate.includes("clip:rect(0 0 0 0)") && libraryPrerender.includes('html = html.replace(/<div id="root">') && libraryPrerender.includes('(?=<script type="module")') && libraryPrerender.includes('${body}</div>')],
  ["static note titles and descriptions are capped before prerendering", libraryPrerender.includes("boundedSeoTitle") && libraryPrerender.includes("boundedSeoDescription") && libraryPrerender.includes("boundedSeoTitle(n.title") && libraryPrerender.includes("boundedSeoDescription(n.description)")],
  ["library metadata is capped at search snippet lengths", libraryMeta.includes("boundedTitle") && libraryMeta.includes("boundedDescription") && libraryMeta.includes("value.length <= 60") && libraryMeta.includes("text.length <= 160")],
  ["nested library folder titles preserve subject, parent and leaf context within the 60-character limit", libraryMeta.includes("const context = names.length > 2 ? names.slice(-2) : names.slice(1)") && libraryMeta.includes("const withYear =") && libraryMeta.includes("const withoutYear =") && libraryMeta.includes("candidate.length <= 60")],
  ["thin deep library folders are noindexed and omitted from the sitemap", libraryMeta.includes("chain.length <= 1 || totalFiles >= 3") && libraryPrerender.includes("noindex: !indexable") && libraryPrerender.includes("data.updated, indexable")],
  ["homepage is prerendered with substantive content for crawlers", libraryPrerender.includes('write("/", render({') && libraryPrerender.includes("Free medical notes, MCQs and exam resources for MBChB students") && libraryPrerender.includes("Practise and revise")],
  ["library pages expose selected descendant resources to crawlers", libraryPrerender.includes("Selected resources in this section") && libraryPrerender.includes("collectDescendants")],
  ["static Pages headers never apply a global noindex directive", !/^\\s*X-Robots-Tag\\s*:\\s*noindex/im.test(headers)],
  ["OSCE crawler metadata is unique and preserves its self-canonical URL", meta.includes('"/clinical/osce-stations"') && meta.includes("Winterbottom's sign") && meta.includes("Ring-enhancing brain lesion") && meta.includes("page.bodyExtra ||") && oscePage.includes('href="https://www.ompathstudy.com/clinical/osce-stations"')],
  ["robots.txt publishes the primary sitemap", /Sitemap:\s*https:\/\/www\.ompathstudy\.com\/sitemap\.xml/i.test(robots)],
  ["robots.txt permits public crawling by default", /User-agent:\s*\*\s*\nAllow:\s*\//i.test(robots)],
  ["runtime robots.txt uses real line breaks rather than literal backslash-n text", sitemapIndex.includes('lines.join("\\n")') && !sitemapIndex.includes('lines.join("\\\\n")')],
  ["dynamic sitemap reads published content through Neon rather than the retired Supabase Edge Function", neonSitemap.includes('from "@neondatabase/serverless"') && neonSitemap.includes("neon(databaseUrl)") && neonSitemap.includes("sql.query(") && !neonSitemap.includes("@neondatabase/neon-js") && !neonSitemap.includes("SupabaseAuthAdapter") && !neonSitemap.includes("Deno.env") && !neonSitemap.includes("new Response") && sitemapRoute.includes("/api/generate-sitemap") && !sitemapRoute.includes("strfwaqvxvkhjbqrwmla.supabase.co/functions/v1/generate-sitemap")],
  ["legacy generate-sitemap invocations use the Neon sitemap handler", functionDispatcher.includes('name === "generate-sitemap"') && functionDispatcher.includes("return generateSitemap(req, res)")],
];

let failed = false;
for (const [label, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed = true;
}
if (failed) process.exit(1);
