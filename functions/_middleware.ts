import { wrapPage } from "./_lib/wrapPage.js";
import { KISWAHILI_CATEGORY, NEWS_CATEGORY, QUESTIONS_CATEGORY, newsListPage, newsPage, questionsListPage } from "./_lib/newsPages.js";
import { readNewsTags } from "../api/_lib/newsHtml.js";
import mainOgMeta from "../api/og-meta.ts";
import { neon } from "@neondatabase/serverless";
import ensureUser from "../api/_lib/ensureUser.js";
import neonFunctions from "../api/neon-functions.js";
import { runCloudflarePagesHandler } from "./_lib/cloudflare-pages-handler.js";
import { isPrerenderedStaticPath } from "./_lib/prerendered-routes.ts";
import { createCrawlerFallbackHtml } from "./_lib/crawlerFallback.ts";
import { onRequest as aiChat } from "./api/ai-chat.js";
import { onRequest as aiHistory } from "./api/ai-history.js";
import { onRequest as publishingMcp } from "./api/mcp.js";
import { onRequest as topicWriteRoute } from "./api/topic-write.js";
import aiHandler from "../api/ai.js";
import { backToApp } from "./_lib/appReturn.ts";
import mergedContent from "./_lib/mergedContent.json";
import mergedTopics from "./_lib/mergedTopics.json";
import { handleDataApiCache, handleGuestData } from "./_lib/dataApiCache.ts";
import { MAIN, SITES, addressOf, elsewhere, onlyHere, rehome, siteOfHost } from "../src/lib/hosts.js";
import { groupsSent, nextDb, published } from "./_lib/nextData.js";
import { RULES_KEY, currentRules, ruleFor } from "./_lib/pageRules.js";
import { onRequestGet as nextGet, onRequestPost as nextPost } from "./api/pulse.js";
import { nextSitemap, serverPage } from "../src/next/pages.js";
import { onRequestGet as storiesMap } from "./stories-sitemap.xml.ts";

type StoriesEnv = { DATABASE_URL?: string };
type PagesContext = { request: Request; env: StoriesEnv; next: (input?: Request) => Promise<Response> };
type StoryRow = { id:string; title:string; slug:string|null; content:string; category:string; created_at:string; cover_image_url?:string|null; meta_title?:string|null; meta_description?:string|null; tags?:string[]|null; reading_time_minutes?:number|null };
const ORIGIN = MAIN;
const OLD_STORIES_HOST = "stories.ompathstudy.com";
const escapeHtml = (value:unknown) => String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const plainText = (value:string) => String(value || "").replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/\s+/g," ").trim();
async function rows(env: StoriesEnv, sqlText: string, params: unknown[] = []): Promise<StoryRow[] | null> {
  if (!env.DATABASE_URL) return null;
  try {
    return await neon(env.DATABASE_URL).query(sqlText, params) as StoryRow[];
  } catch (error) {
    console.error("[stories-seo] Neon lookup failed:", error instanceof Error ? error.message : String(error));
    return null;
  }
}
function documentHtml(title:string,description:string,canonical:string,body:string,image?:string,schema?:unknown) {
  const picture = image || ORIGIN+"/api/note-card?"+new URLSearchParams({ title: title.split(" | ")[0].slice(0,110), kind: canonical.includes("/questions") ? "Health questions" : canonical.includes("/news") ? "Health news" : "Stories" });
  const imageTag = '<meta property="og:image" content="'+escapeHtml(picture)+'"><meta name="twitter:image" content="'+escapeHtml(picture)+'">';
  const schemaJson = schema ? (JSON.stringify(schema) || "{}").replace(/</g,"\\u003c") : "";
  const schemaTag = schema ? '<script type="application/ld+json">'+schemaJson+'</script>' : "";
  return '<!doctype html><html lang="'+(canonical.startsWith(ORIGIN+"/maswali") ? "sw" : "en")+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escapeHtml(title)+'</title><meta name="description" content="'+escapeHtml(description)+'"><meta name="google-site-verification" content="WQ-oZVkclIKT-OInvOJdwY300YAl1L5qb2WVv1aERfw"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="canonical" href="'+escapeHtml(canonical)+'"><meta property="og:type" content="article"><meta property="og:site_name" content="OmpathStudy"><meta property="og:title" content="'+escapeHtml(title)+'"><meta property="og:description" content="'+escapeHtml(description)+'"><meta property="og:url" content="'+escapeHtml(canonical)+'"><meta name="twitter:card" content="summary_large_image">'+imageTag+schemaTag+'<style>body{max-width:850px;margin:40px auto;padding:0 20px;font:18px/1.75 Georgia,serif;color:#263b30}a{color:#315e47}h1{font-size:2.5rem;line-height:1.1}small{color:#64746a;font:13px Arial}</style></head><body><header><a href="/" style="font-weight:bold;font-size:24px;text-decoration:none">Stories.</a></header>'+body+'<footer><p><a href="/stories">Explore more stories</a> · <a href="/share-your-story">Share your story</a></p></footer></body></html>';
}
const MERGED_PAGES: Record<string, string> = { "/about": "/about-us", "/library": "/books", "/year-4/semester-one-exam-hub": "/exam-revision", "/exam-challenge": "/friend-zone" };
export function keptAddress(path: string): string | null {
  let plain = path;
  try { plain = decodeURIComponent(path); } catch { /* a badly encoded address is looked up as it is */ }
  const topic = /^\/topic\/([^/]+)$/.exec(plain)?.[1], topics = mergedTopics as Record<string, string>;
  if (topic && Object.hasOwn(topics, topic)) return `/topic/${topics[topic]}`;
  const merged = mergedContent as Record<string, string>;
  return Object.hasOwn(MERGED_PAGES, plain) ? MERGED_PAGES[plain] : Object.hasOwn(merged, plain) ? merged[plain].split("/").map(encodeURIComponent).join("/") : null;
}

/** Health and the other courses have addresses of their own (src/lib/hosts.js). A Worker passes them on with the name of the site in a header. */
function siteAsked(request: Request) {
  const named = request.headers.get("x-ompath-site") || "";
  return Object.hasOwn(SITES, named) ? named as keyof typeof SITES : siteOfHost(new URL(request.url).hostname);
}
const xmlAnswer = (body: string, from: Response) => new Response(body, { status: from.status, headers: { "content-type": "application/xml; charset=utf-8", "cache-control": from.headers.get("cache-control") || "public, max-age=300" } });
const moved = (location: string) => new Response(null, { status: 301, headers: { location, "cache-control": "public, max-age=3600" } });

export const onRequest = async (context: PagesContext): Promise<Response> => {
  const request = context.request, url = new URL(request.url), here = siteAsked(request);
  if (url.pathname.replace(/\/$/, "") === "/symptom-checker") return moved((here ? addressOf("/symptoms") : "/symptoms") + url.search);
  const reads = request.method === "GET" || request.method === "HEAD";
  if (!here || !reads || url.pathname.startsWith("/api/")) return answer(context);
  // addresses an administrator moved or closed (functions/_lib/pageRules.js)
  if (!/\.[a-z0-9]{2,5}$|^\/(?:assets|admin|auth)(?:\/|$)/i.test(url.pathname) && url.pathname !== "/") {
    const rules = await currentRules(async () => (await nextDb(context.env).query("SELECT value FROM public.app_settings WHERE key = $1", [RULES_KEY]))[0]?.value, (work: Promise<unknown>) => context.waitUntil?.(work)).catch(() => null);
    const rule = rules && ruleFor(rules, url.pathname);
    if (rule?.to) return moved(rule.to.startsWith("/") ? addressOf(rule.to) : rule.to);
    if (rule?.gone) return new Response(documentHtml("This page is closed | OmpathStudy", "This page was taken down.", ORIGIN + url.pathname, "<h1>This page is closed</h1><p>It was taken down. <a href='/search'>Search the site</a> or go to the <a href='/'>front page</a>.</p>").replace('content="index,follow', 'content="noindex,follow'), { status: 410, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  }
  // the Android app shows every page inside the main address
  if (!(request.headers.get("user-agent") || "").includes("OmpathApp/")) {
    const to = elsewhere(here, url.pathname, url.search);
    if (to) return moved(to);
  }
  if (url.pathname === "/stories-sitemap.xml") { const made = await storiesMap(context as never); return made.ok ? xmlAnswer(onlyHere(await made.text(), here), made) : made; }
  if (here === "study") {
    if (/^\/(courses|it|business|hospitality|social|science)-sitemap/.test(url.pathname)) return moved(addressOf(url.pathname));
    if (url.pathname === "/pulse-sitemap.xml") return moved(`https://${SITES.pulse.host}/pulse-sitemap.xml`);
    if (url.pathname === "/questions-sitemap.xml") return moved(`https://${SITES.health.host}/questions-sitemap.xml`);
    if (url.pathname === "/news-sitemap.xml") return moved(`https://${SITES.health.host}/news-sitemap.xml`);
  } else {
    if (here === "pulse" && url.pathname === "/pulse-sitemap.xml") {
      try { return new Response(nextSitemap(await published(context.env, (work: Promise<unknown>) => context.waitUntil?.(work))), { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=600" } }); }
      catch { return new Response("The list is not ready.", { status: 503, headers: { "retry-after": "300" } }); }
    }
    if (url.pathname === "/robots.txt") {
      const rules = await (await context.next()).text(), site = `https://${SITES[here].host}`;
      return new Response(`${rules.replace(/^Sitemap:.*\n?/gm, "").trimEnd()}\n\nSitemap: ${site}/sitemap.xml\n`, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
    }
    if (url.pathname === "/sitemap.xml") {
      const files = here === "pulse" ? ["pulse-sitemap.xml"] : here === "health" ? ["questions-sitemap.xml", "stories-sitemap.xml", "news-sitemap.xml"] : ["courses", "it", "business", "hospitality", "social", "science"].map((s) => `${s}-sitemap.xml`);
      return xmlAnswer(`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${files.map((f) => `<sitemap><loc>https://${SITES[here].host}/${f}</loc></sitemap>`).join("")}</sitemapindex>`, new Response(null));
    }
  }
  const made = await answer(context, here), kind = made.headers.get("content-type") || "";
  const read = /xml/i.test(kind) || (/text\/html/i.test(kind) && BOT.test(request.headers.get("user-agent") || ""));
  if (!read || !made.body) return made;
  const headers = new Headers(made.headers);
  for (const h of ["content-length", "content-encoding", "etag"]) headers.delete(h);
  return new Response(rehome(await made.text(), here), { status: made.status, statusText: made.statusText, headers });
};
const BOT = /(bot|crawl|spider|google|bing|yandex|baidu|facebookexternalhit|whatsapp|telegram|discord|slack|linkedin|twitter|openseo-audit|ompathstudymonitor|inspectiontool|(?:chatgpt|claude|perplexity|mistralai)-user)/i;

const answer = async (context:PagesContext, here: ReturnType<typeof siteAsked> = null):Promise<Response> => {
  const request = context.request;
  const url = new URL(request.url);
  // the front page of a section site is that section's own first page
  const asked = url.pathname.replace(/\/+$/,"") || "/", path = asked === "/" && here && here !== "study" ? SITES[here].home : asked;
  const ua = request.headers.get("user-agent") || "";
  const bot = BOT.test(ua);
  const host = url.hostname.toLowerCase();

  // News and stories live on the main site since 27 Dec 2026. Every page of the old subdomain moved for good to the same address here.
  if (host === OLD_STORIES_HOST && (request.method === "GET" || request.method === "HEAD") && !path.startsWith("/api/")) {
    return new Response(null, { status: 301, headers: { location: addressOf((path === "/" ? "/stories" : path) + url.search), "cache-control": "public, max-age=86400" } });
  }
  const storyPath = path === "/wrap" || path.startsWith("/wrap/") || path === "/news" || path.startsWith("/news/") || path === "/questions" || path.startsWith("/questions/") || path === "/maswali" || path.startsWith("/maswali/") || path === "/stories" || path.startsWith("/stories/") || path === "/finalists" || path === "/share-your-story" || path.startsWith("/share-your-story/");

  // Google sign-in started in the Android app comes back here in the phone's browser. Only the app can finish it, so nothing of the site is loaded:
  // it would try the one-time key itself and use it up.
  if (path === "/auth/callback" && url.searchParams.get("app_return") === "1" && !ua.includes("OmpathApp/")) return backToApp(url);

  // Explicitly dispatch critical application APIs from the root Pages middleware.
  // This keeps POST endpoints reachable even if a Pages route manifest or nested
  // function matcher accidentally omits /api/* routes.
  if (path.startsWith("/api/guest-data/")) return handleGuestData(request);
  if (path.startsWith("/api/data-cache/")) return handleDataApiCache(request, (work) => context.waitUntil(work));
  if (path === "/api/pulse") return request.method === "POST" ? nextPost(context as any) : nextGet(context as any);
  if (path === "/api/ensure-user") return runCloudflarePagesHandler(ensureUser, request);
  if (path === "/api/neon-functions") return runCloudflarePagesHandler(neonFunctions, request);
  // /api/ai (Ompath AI chat, topic writing and the publication status poll) is the
  // site's busiest POST endpoint. Dispatch it here as well, so a missing route
  // manifest entry cannot 404 the topic pages and the AI assistant along with it.
  if (path === "/api/ai") return runCloudflarePagesHandler(aiHandler, request);
  if (path === "/api/topic-write") return topicWriteRoute({ request });
  if (path === "/api/ai-chat") return aiChat(context as any);
  if (path === "/api/ai-history") return aiHistory(context as any);
  if (path === "/api/mcp") return publishingMcp(context as any);

  // Repeated posts that were taken down on 26 Dec 2026, and pages merged into another, send the reader to the copy that was kept.
  if ((request.method === "GET" || request.method === "HEAD")) {
    const kept = keptAddress(path);
    if (kept) return new Response(null, { status: 301, headers: { location: new URL(kept, request.url).toString(), "cache-control": "public, max-age=3600" } });
  }

  // Browsers that visited before 25 Dec 2026 hold a permanent redirect from /papers to /papers/. The asset server now sends
  // /papers/ back to /papers, which loops for them, so a visitor asking for the slashed address is given the page itself.
  // Crawlers still get the redirect, and the page names the plain address as its canonical.
  if (!bot && (request.method === "GET" || request.method === "HEAD")
    && path !== "/" && url.pathname.endsWith("/") && isPrerenderedStaticPath(path)) {
    const plain = new URL(request.url);
    plain.pathname = path;
    return context.next(new Request(plain, request));
  }

  // OmpathPulse: opportunities, health days and groups, written out from the same data as the page
  if (path === "/pulse" || path.startsWith("/opportunities/") || path === "/health-days" || path === "/health-groups" || path === "/add-opportunity") {
    if (!bot) return context.next();
    let list; try { list = await published(context.env, (work: Promise<unknown>) => context.waitUntil?.(work)); } catch { return context.next(); }
    const groups = path === "/health-groups" ? await groupsSent(context.env, (work: Promise<unknown>) => context.waitUntil?.(work)).catch(() => []) : [];
    const page = serverPage(decodeURIComponent(path), list, undefined, groups);
    const html = page ? documentHtml(page.title, page.description, page.canonical, page.body, page.image ?? ORIGIN + "/og-default.png", page.schema) : documentHtml("Not listed any more | OmpathPulse", "This opportunity is no longer listed. See what is open now.", addressOf("/pulse"), "<h1>This one is no longer listed</h1><p><a href='/pulse'>See what is open now</a></p>");
    const own = html.replace('content="OmpathStudy"><meta property="og:title"', 'content="OmpathPulse"><meta property="og:title"').replace(/<header>.*?<\/header>/s, `<header><a href="/pulse" style="font-weight:bold;font-size:24px;text-decoration:none">OmpathPulse</a></header>`).replace(/<footer>.*?<\/footer>/s, `<footer><p><a href="/pulse">Everything open now</a> · <a href="/topics">Study notes</a> · <a href="/health">Health</a></p></footer>`);
    return new Response(page?.noindex || !page ? own.replace('content="index,follow', 'content="noindex,follow') : own, { status: page ? 200 : 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60, s-maxage=300", "x-content-type-options": "nosniff", ...(page && !page.noindex ? {} : { "x-robots-tag": "noindex, follow" }) } });
  }

  // Main-site crawler rendering: keep article, MCQ, flashcard, exam and hub metadata
  // inside Cloudflare Pages Functions, with no external deployment rewrites.
  if (!storyPath) {
    // Serve full build-time HTML directly to crawlers on routes that are already prerendered.
    // A page under a prerendered root only counts as prerendered if a built file really exists for it: new topics and papers
    // are created after the build, and the app shell that answers for them names the home page as its canonical.
    if (bot && !url.searchParams.has("write") && isPrerenderedStaticPath(path) && path.replace(/\/+$/, "") !== "" && !/^\/(library|notes|topics|course-outlines|timetable|papers|dental)\/?$/.test(path)) {
      const built = await context.next();
      const html = built.status === 200 && /text\/html/i.test(built.headers.get("content-type") || "") ? await built.text() : "";
      const own = MAIN + path.replace(/\/+$/, "");
      if (!html || html.includes(`rel="canonical" href="${own}"`)) {
        return html ? new Response(html, { status: built.status, statusText: built.statusText, headers: built.headers }) : built;
      }
      // not built: fall through to the database-backed crawler page below
    } else if (!bot || url.searchParams.has("write") || isPrerenderedStaticPath(path) || path.startsWith("/api/") || path.startsWith("/assets/") || /\.(xml|txt|json|js|css|png|jpe?g|webp|svg|ico|woff2?|html)$/i.test(path) || path.startsWith("/google")) return context.next();
    // a short or other name of a topic (hiv, af) has no page of its own: crawlers are sent to the topic, as readers are
    const other = /^\/topic\/([^/]+)$/.exec(path)?.[1];
    if (other && context.env.ASSETS) {
      const names: Record<string, string> = await context.env.ASSETS.fetch(new URL("/topics/aliases.json", request.url)).then((r: Response) => (r.ok ? r.json() : {})).catch(() => ({}));
      const key = decodeURIComponent(other).toLowerCase(), slug = [key, key.replace(/-/g, " ")].filter((k) => Object.hasOwn(names, k)).map((k) => names[k])[0];
      if (slug && slug !== key) return Response.redirect(`${MAIN}/topic/${slug}`, 301);
    }
    const target = new URL("/api/og-meta", request.url);
    target.searchParams.set("path", path + url.search);
    const rendered = await mainOgMeta(new Request(target, request));

    // Neon may temporarily refuse metadata reads when the project's transfer
    // quota is exhausted. Do not turn otherwise valid public articles into 503
    // pages for crawlers: fall back to the normal SPA document so capable
    // crawlers can render its client-side metadata when Neon recovers.
    const ogError = rendered.headers.get("x-og-error-code") || "";
    if (rendered.status >= 500 && ogError.startsWith("NEON_")) {
      console.error("[seo-metadata-fallback]", { path, error: ogError });
      const fallback = await context.next();
      const html = await fallback.text();
      const document = createCrawlerFallbackHtml(html, path, request.url);
      const headers = new Headers(fallback.headers);
      headers.set("x-ompath-seo-fallback", "path-specific-shell");
      headers.set("cache-control", "no-store");
      headers.set("content-type", "text/html; charset=utf-8");
      headers.delete("content-length");
      headers.delete("content-encoding");
      headers.delete("etag");
      return new Response(document, { status: fallback.status, statusText: fallback.statusText, headers });
    }
    return rendered;
  }

  if (!bot || url.searchParams.has("write")) return context.next();
  // health reports and guides
  if (path === "/wrap" || path.startsWith("/wrap/")) {
    const page = wrapPage(path);
    if (!page) return new Response(documentHtml("Page not found | OmpathStudy", "There is no Wrap for this year.", ORIGIN + path, "<h1>Page not found</h1><p><a href='/wrap'>The newest Wrap</a></p>"), { status: 404, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });
    return new Response(documentHtml(page.title, page.description, page.canonical, page.body, page.image, page.schema), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
  }
  if (path === "/news" || path.startsWith("/news/") || path === "/questions" || path.startsWith("/questions/") || path === "/maswali" || path.startsWith("/maswali/")) {
    const swahili = path.startsWith("/maswali"), asked = swahili || path.startsWith("/questions"), home = swahili ? "/maswali" : asked ? "/questions" : "/news", category = swahili ? KISWAHILI_CATEGORY : asked ? QUESTIONS_CATEGORY : NEWS_CATEGORY;
    const list = await rows(context.env, `SELECT id,title,slug,category,created_at,meta_description,cover_image_url,tags FROM public.stories WHERE category = $1 AND published = true AND deleted_at IS NULL ORDER BY created_at DESC LIMIT ${asked ? 2000 : 200}`, [category]);
    if (list === null) return context.next();
    const send = (page: any, status = 200) => new Response(documentHtml(page.title, page.description, page.canonical, page.body, page.image, page.schema), { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60, s-maxage=300", "x-content-type-options": "nosniff" } });
    if (path.startsWith(home + "/")) {
      const slug = decodeURIComponent(path.slice(home.length + 1));
      const report = (await rows(context.env, `SELECT id,title,slug,content,category,created_at,cover_image_url,meta_title,meta_description,tags FROM public.stories WHERE slug = $1 AND category = $2 AND published = true AND deleted_at IS NULL LIMIT 1`, [slug, category]))?.[0];
      if (!report) return new Response(documentHtml("Article not found | OmpathStudy", "This article could not be found.", ORIGIN + path, "<h1>Article not found</h1><p><a href='" + home + "'>" + (asked ? "All health questions" : "All health news") + "</a></p>"), { status: 404, headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" } });
      const others = list.filter((r) => r.slug !== report.slug), subject = asked ? readNewsTags(report.tags)?.about : "";
      // answers about the same illness come first
      return send(newsPage(report, [...others.filter((r) => subject && readNewsTags(r.tags)?.about === subject), ...others].filter((r, i, a) => a.indexOf(r) === i).slice(0, asked ? 10 : 6)));
    }
    if (asked) return send(questionsListPage(list, url.searchParams.get("about") || "", swahili));
    const page = newsListPage(list, url.searchParams.get("section") || "", url.searchParams.get("region") || url.searchParams.get("place") || "");
    page.body += "</main>";
    const listed = send(page); if (page.empty) listed.headers.set("x-robots-tag", "noindex, follow");
    return listed;
  }
  if (path.startsWith("/stories/")) {
    const param = decodeURIComponent(path.slice("/stories/".length));
    const eligible = "published = true AND deleted_at IS NULL AND password_protected = false AND (scheduled_at IS NULL OR scheduled_at <= now())";
    let found = await rows(context.env, `SELECT id,title,slug,content,category,created_at,cover_image_url,meta_title,meta_description,tags,reading_time_minutes FROM public.stories WHERE ${eligible} AND slug = $1 LIMIT 1`, [param]);
    if (found === null) return context.next();
    if (!found.length) {
      const match = param.match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i);
      if (match) {
        found = await rows(context.env, `SELECT id,title,slug,content,category,created_at,cover_image_url,meta_title,meta_description,tags,reading_time_minutes FROM public.stories WHERE ${eligible} AND id = $1 LIMIT 1`, [match[0]]);
        if (found === null) return context.next();
      }
    }
    const story = found[0];
    if (!story) return new Response(documentHtml("Story not found | OmpathStudy","This story could not be found.",ORIGIN+path,"<h1>Story not found</h1><p>The story may have been removed or is no longer published.</p>"),{status:404,headers:{"content-type":"text/html; charset=utf-8","x-robots-tag":"noindex"}});
    if (story.category === QUESTIONS_CATEGORY && story.slug) return new Response(null, { status: 301, headers: { location: ORIGIN + "/questions/" + story.slug } });
    if (story.category === KISWAHILI_CATEGORY && story.slug) return new Response(null, { status: 301, headers: { location: ORIGIN + "/maswali/" + story.slug } });
    if (story.category === NEWS_CATEGORY && story.slug) return new Response(null, { status: 301, headers: { location: ORIGIN + "/news/" + story.slug } });
    const text = plainText(story.content || "");
    const description = String(story.meta_description || text.slice(0,160) || "Read an original story on Stories.").slice(0,160);
    const title = String(story.meta_title || (story.title+" | OmpathStudy"));
    const canonical = ORIGIN+"/stories/"+(story.slug || param);
    const body = "<article><p><small>"+escapeHtml(story.category || "Community story")+" · "+escapeHtml(story.reading_time_minutes || Math.max(1,Math.ceil(text.split(" ").length/220)))+" min read</small></p><h1>"+escapeHtml(story.title)+"</h1><p>"+escapeHtml(description)+"</p><article><p>"+escapeHtml(text.slice(0,100000))+"</p></article></article>";
    const schema = {"@context":"https://schema.org","@type":"Article","headline":story.title,"description":description,"articleBody":text.slice(0,12000),"image":story.cover_image_url || undefined,"datePublished":story.created_at,"dateModified":story.created_at,"author":{"@type":"Person","name":"Community writer"},"publisher":{"@type":"Organization","name":"OmpathStudy","url":ORIGIN},"mainEntityOfPage":canonical};
    return new Response(documentHtml(title,description,canonical,body,story.cover_image_url || undefined,schema),{headers:{"content-type":"text/html; charset=utf-8","cache-control":"public, max-age=60, s-maxage=300","x-content-type-options":"nosniff"}});
  }
  if (path.startsWith("/share-your-story") || path === "/finalists") {
    const title = "Share your story | OmpathStudy";
    const description = "Everyone has a story worth sharing. Publish personal experiences, ideas, knowledge and creative writing. Your name can stay private.";
    const body = "<h1>Your story deserves to be heard</h1><p>"+escapeHtml(description)+"</p><p><a href='/stories?write=1'>Start writing</a></p>";
    return new Response(documentHtml(title,description,ORIGIN+path,body),{headers:{"content-type":"text/html; charset=utf-8","cache-control":"public, max-age=60"}});
  }
  const recent = await rows(context.env, `SELECT id,title,slug,category,created_at,meta_description,cover_image_url,content FROM public.stories
    WHERE category NOT IN ('Health news', 'Health questions', 'Maswali ya afya') AND published = true AND deleted_at IS NULL AND password_protected = false
      AND (scheduled_at IS NULL OR scheduled_at <= now())
    ORDER BY created_at DESC LIMIT 20`);
  if (recent === null) return context.next();
  const links = recent.map(s => {
    const slug = s.slug || s.id;
    return "<article><h2><a href='/stories/"+escapeHtml(slug)+"'>"+escapeHtml(s.title)+"</a></h2><small>"+escapeHtml(s.category || "Community story")+"</small><p>"+escapeHtml(s.meta_description || plainText(s.content || "").slice(0,180))+"</p></article>";
  }).join("");
  const title = "Medical student stories | OmpathStudy";
  const description = "Real experiences from medical school: clinical rotations, exams, first year and life as a finalist, written by the students who lived them.";
  const body = "<main><h1>Student stories</h1><p>"+escapeHtml(description)+"</p><p><a href='/share-your-story'>Write for Stories</a></p><h2>Recently published</h2>"+(links || "<p>New stories will appear here soon.</p>")+"</main>";
  const schema = {"@context":"https://schema.org","@type":"CollectionPage","name":"Student stories","url":ORIGIN+"/stories","description":description,"publisher":{"@type":"Organization","name":"OmpathStudy"}};
  return new Response(documentHtml(title,description,ORIGIN+"/stories",body,undefined,schema),{headers:{"content-type":"text/html; charset=utf-8","cache-control":"public, max-age=60, s-maxage=300","x-content-type-options":"nosniff"}});
};
