const PRERENDERED_ROOTS = [
  "/library",
  "/notes",
  "/topic",
  "/topics",
  "/course-outlines",
  "/timetable",
  "/papers",
  // the past paper sections (src/data/sections.json), all written out by scripts/dental/prerender-dental.mjs
  "/dental",
  "/it",
  "/business",
  "/hospitality",
  "/social",
  "/science",
  // the research hub, written out by scripts/research/prerender-research.mjs
  "/research",
] as const;

/**
 * These routes have real HTML documents generated during the Cloudflare Pages
 * build. Search crawlers must receive those documents directly, not the
 * generic app-shell metadata response used for database-backed pages.
 */
export function isPrerenderedStaticPath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return PRERENDERED_ROOTS.some((root) => path === root || path.startsWith(root + "/"));
}
