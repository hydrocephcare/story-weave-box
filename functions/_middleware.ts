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
import mergedContent from "./_lib/mergedContent.json";
import mergedTopics from "./_lib/mergedTopics.json";
import { handleDataApiCache } from "./_lib/dataApiCache.ts";

type StoriesEnv = { DATABASE_URL?: string };
type PagesContext = { request: Request; env: StoriesEnv; next: (input?: Request) => Promise<Response> };
type StoryRow = { id:string; title:string; slug:string|null; content:string; category:string; created_at:string; cover_image_url?:string|null; meta_title?:string|null; meta_description?:string|null; tags?:string[]|null; reading_time_minutes?:number|null };
const ORIGIN = "https://stories.ompathstudy.com";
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
  const imageTag = image ? '<meta property="og:image" content="'+escapeHtml(image)+'"><meta name="twitter:image" content="'+escapeHtml(image)+'">' : "";
  const schemaJson = schema ? (JSON.stringify(schema) || "{}").replace(/</g,"\\u003c") : "";
  const schemaTag = schema ? '<script type="application/ld+json">'+schemaJson+'</script>' : "";
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escapeHtml(title)+'</title><meta name="description" content="'+escapeHtml(description)+'"><meta name="google-site-verification" content="WQ-oZVkclIKT-OInvOJdwY300YAl1L5qb2WVv1aERfw"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="canonical" href="'+escapeHtml(canonical)+'"><meta property="og:type" content="article"><meta property="og:site_name" content="Stories"><meta property="og:title" content="'+escapeHtml(title)+'"><meta property="og:description" content="'+escapeHtml(description)+'"><meta property="og:url" content="'+escapeHtml(canonical)+'"><meta name="twitter:card" content="summary_large_image">'+imageTag+schemaTag+'<style>body{max-width:850px;margin:40px auto;padding:0 20px;font:18px/1.75 Georgia,serif;color:#263b30}a{color:#315e47}h1{font-size:2.5rem;line-height:1.1}small{color:#64746a;font:13px Arial}</style></head><body><header><a href="/" style="font-weight:bold;font-size:24px;text-decoration:none">Stories.</a></header>'+body+'<footer><p><a href="/stories">Explore more stories</a> · <a href="/share-your-story">Share your story</a></p></footer></body></html>';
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

export const onRequest = async (context:PagesContext):Promise<Response> => {
  const request = context.request;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/,"") || "/";
  const ua = request.headers.get("user-agent") || "";
  const bot = /(bot|crawl|spider|google|bing|yandex|baidu|facebookexternalhit|whatsapp|telegram|discord|slack|linkedin|twitter|openseo-audit|ompathstudymonitor|inspectiontool)/i.test(ua);
  const host = url.hostname.toLowerCase();

  // Explicitly dispatch critical application APIs from the root Pages middleware.
  // This keeps POST endpoints reachable even if a Pages route manifest or nested
  // function matcher accidentally omits /api/* routes.
  if (path.startsWith("/api/data-cache/")) return handleDataApiCache(request, (work) => context.waitUntil(work));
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
  if (host !== "stories.ompathstudy.com" && (request.method === "GET" || request.method === "HEAD")) {
    const kept = keptAddress(path);
    if (kept) return new Response(null, { status: 301, headers: { location: new URL(kept, request.url).toString(), "cache-control": "public, max-age=3600" } });
  }

  // Browsers that visited before 25 Dec 2026 hold a permanent redirect from /papers to /papers/. The asset server now sends
  // /papers/ back to /papers, which loops for them, so a visitor asking for the slashed address is given the page itself.
  // Crawlers still get the redirect, and the page names the plain address as its canonical.
  if (!bot && host !== "stories.ompathstudy.com" && (request.method === "GET" || request.method === "HEAD")
    && path !== "/" && url.pathname.endsWith("/") && isPrerenderedStaticPath(path)) {
    const plain = new URL(request.url);
    plain.pathname = path;
    return context.next(new Request(plain, request));
  }

  // Main-site crawler rendering: keep article, MCQ, flashcard, exam and hub metadata
  // inside Cloudflare Pages Functions, with no external deployment rewrites.
  if (host !== "stories.ompathstudy.com") {
    // Serve full build-time HTML directly to crawlers on routes that are already prerendered.
    // A page under a prerendered root only counts as prerendered if a built file really exists for it: new topics and papers
    // are created after the build, and the app shell that answers for them names the home page as its canonical.
    if (bot && !url.searchParams.has("write") && isPrerenderedStaticPath(path) && path.replace(/\/+$/, "") !== "" && !/^\/(library|notes|topics|course-outlines|timetable|papers|dental)\/?$/.test(path)) {
      const built = await context.next();
      const html = built.status === 200 && /text\/html/i.test(built.headers.get("content-type") || "") ? await built.text() : "";
      const own = new URL(path.replace(/\/+$/, ""), request.url).toString();
      if (!html || html.includes(`rel="canonical" href="${own}"`)) {
        return html ? new Response(html, { status: built.status, statusText: built.statusText, headers: built.headers }) : built;
      }
      // not built: fall through to the database-backed crawler page below
    } else if (!bot || url.searchParams.has("write") || isPrerenderedStaticPath(path) || path.startsWith("/api/") || path.startsWith("/assets/") || /\.(xml|txt|json|js|css|png|jpe?g|webp|svg|ico|woff2?|html)$/i.test(path) || path.startsWith("/google")) return context.next();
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

  if (!bot || (url.searchParams.has("write")) || !["/","/stories","/share-your-story","/finalists"].includes(path) && !path.startsWith("/stories/")) return context.next();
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
    if (!story) return new Response(documentHtml("Story not found | Stories","This story could not be found.",ORIGIN+path,"<h1>Story not found</h1><p>The story may have been removed or is no longer published.</p>"),{status:404,headers:{"content-type":"text/html; charset=utf-8","x-robots-tag":"noindex"}});
    const text = plainText(story.content || "");
    const description = String(story.meta_description || text.slice(0,160) || "Read an original story on Stories.").slice(0,160);
    const title = String(story.meta_title || (story.title+" | Stories"));
    const canonical = ORIGIN+"/stories/"+(story.slug || param);
    const body = "<article><p><small>"+escapeHtml(story.category || "Community story")+" · "+escapeHtml(story.reading_time_minutes || Math.max(1,Math.ceil(text.split(" ").length/220)))+" min read</small></p><h1>"+escapeHtml(story.title)+"</h1><p>"+escapeHtml(description)+"</p><article><p>"+escapeHtml(text.slice(0,100000))+"</p></article></article>";
    const schema = {"@context":"https://schema.org","@type":"Article","headline":story.title,"description":description,"articleBody":text.slice(0,12000),"image":story.cover_image_url || undefined,"datePublished":story.created_at,"dateModified":story.created_at,"author":{"@type":"Person","name":"Community writer"},"publisher":{"@type":"Organization","name":"Stories","url":ORIGIN},"mainEntityOfPage":canonical};
    return new Response(documentHtml(title,description,canonical,body,story.cover_image_url || undefined,schema),{headers:{"content-type":"text/html; charset=utf-8","cache-control":"public, max-age=60, s-maxage=300","x-content-type-options":"nosniff"}});
  }
  if (path === "/share-your-story" || path === "/finalists") {
    const title = "Share your story | Stories";
    const description = "Everyone has a story worth sharing. Publish personal experiences, ideas, knowledge and creative writing. Your name can stay private.";
    const body = "<h1>Your story deserves to be heard</h1><p>"+escapeHtml(description)+"</p><p><a href='/stories?write=1'>Start writing</a></p>";
    return new Response(documentHtml(title,description,ORIGIN+path,body),{headers:{"content-type":"text/html; charset=utf-8","cache-control":"public, max-age=60"}});
  }
  const recent = await rows(context.env, `SELECT id,title,slug,category,created_at,meta_description,cover_image_url,content FROM public.stories
    WHERE published = true AND deleted_at IS NULL AND password_protected = false
      AND (scheduled_at IS NULL OR scheduled_at <= now())
    ORDER BY created_at DESC LIMIT 20`);
  if (recent === null) return context.next();
  const links = recent.map(s => {
    const slug = s.slug || s.id;
    return "<article><h2><a href='/stories/"+escapeHtml(slug)+"'>"+escapeHtml(s.title)+"</a></h2><small>"+escapeHtml(s.category || "Community story")+"</small><p>"+escapeHtml(s.meta_description || plainText(s.content || "").slice(0,180))+"</p></article>";
  }).join("");
  const title = "Stories | Read and Publish Original Stories";
  const description = "Personal experiences, ideas, knowledge and reflections from writers around the world. Read, discover and publish stories on every subject.";
  const body = "<main><h1>Stories</h1><p>"+escapeHtml(description)+"</p><p><a href='/share-your-story'>Write for Stories</a></p><h2>Recently published</h2>"+(links || "<p>New stories will appear here soon.</p>")+"</main>";
  const schema = {"@context":"https://schema.org","@type":"WebSite","name":"Stories","url":ORIGIN,"description":description,"publisher":{"@type":"Organization","name":"Stories"}};
  return new Response(documentHtml(title,description,ORIGIN+"/",body,undefined,schema),{headers:{"content-type":"text/html; charset=utf-8","cache-control":"public, max-age=60, s-maxage=300","x-content-type-options":"nosniff"}});
};
