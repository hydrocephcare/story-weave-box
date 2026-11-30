const PRERENDERED_ROOTS = [
  "/library",
  "/games",
  "/notes",
  "/topic",
  "/topics",
  "/course-outlines",
  "/timetable",
  "/papers",
  "/dental",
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
