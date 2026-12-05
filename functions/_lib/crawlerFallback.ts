const escapeHtml = (value: unknown) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

const humanise = (path: string) => {
  const rawSlug = path.split("/").filter(Boolean).pop() || "Medical study resources";
  let slug = rawSlug;
  try { slug = decodeURIComponent(rawSlug); } catch { /* Keep the original URL segment if malformed. */ }
  return slug.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const resourceKind = (path: string) => {
  if (path.startsWith("/blog/")) return "medical study note";
  if (path.startsWith("/topic/")) return "medical topic";
  if (path.startsWith("/mcqs/")) return "MCQ practice set";
  if (path.startsWith("/papers/")) return "assessment paper";
  if (path.startsWith("/essays/")) return "written-question set";
  if (path.startsWith("/flashcards/")) return "flashcard set";
  if (path.startsWith("/exams/")) return "timed assessment";
  if (path.startsWith("/year/")) return "academic-year study hub";
  return "medical study resource";
};

/**
 * Build a path-specific, non-clinical HTML shell for crawlers when the Neon
 * metadata lookup is unavailable. The SPA replaces this fallback when it
 * mounts; crawlers without JS still receive a self-canonical document.
 */
export function createCrawlerFallbackHtml(html: string, path: string, requestUrl: string): string {
  const pageTitle = humanise(path);
  const title = pageTitle + " | OmpathStudy";
  const kind = resourceKind(path);
  const description = `Study ${pageTitle}, a ${kind} on OmpathStudy. Review the subject, then use related medical notes, assessment papers, MCQ practice and flashcards to reinforce your understanding. Check clinical recommendations against current Kenyan guidance and local protocols.`;
  const canonicalUrl = new URL(path || "/", requestUrl);
  canonicalUrl.search = "";
  canonicalUrl.hash = "";
  if (canonicalUrl.pathname.length > 1) canonicalUrl.pathname = canonicalUrl.pathname.replace(/\/+$/, "");
  const canonical = canonicalUrl.toString();
  const escapedTitle = escapeHtml(title);
  const escapedDescription = escapeHtml(description);
  const escapedCanonical = escapeHtml(canonical);
  const body = `<main id="ompath-crawler-fallback"><h1>${escapeHtml(pageTitle)}</h1><p>${escapedDescription}</p><p>OmpathStudy brings together medical study notes, clinical topics, assessment papers, MCQ practice and flashcards for MBChB students. Use these resources for structured revision and confirm clinical recommendations against current local protocols.</p><p><a href="/topics">Browse medical topics</a> · <a href="/papers">Browse assessments and past papers</a></p></main>`;

  let output = String(html || "");
  const headTags = `<title>${escapedTitle}</title><meta name="description" content="${escapedDescription}"><link rel="canonical" href="${escapedCanonical}"><meta property="og:type" content="article"><meta property="og:title" content="${escapedTitle}"><meta property="og:description" content="${escapedDescription}"><meta property="og:url" content="${escapedCanonical}">`;
  output = output.replace(/<title>[\s\S]*?<\/title>/i, "");
  output = output.replace(/<meta\s+name=["']description["'][^>]*>/gi, "");
  output = output.replace(/<link\s+rel=["']canonical["'][^>]*>/gi, "");
  output = output.replace(/<meta\s+property=["']og:(?:type|title|description|url)["'][^>]*>/gi, "");
  output = output.replace(/<\/head>/i, headTags + "</head>");
  output = output.replace(/<div\s+id=["']root["']\s*>\s*<\/div>/i, `<div id="root">${body}</div>`);
  return output;
}
