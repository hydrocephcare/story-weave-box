import sitemapIndex from "../api/_lib/sitemap-index.js";
import { runCloudflarePagesHandler } from "./_lib/cloudflare-pages-handler.js";

export const onRequestGet = async ({ request }: { request: Request }): Promise<Response> => {
  const url = new URL("/api/sitemap-index?mode=robots", request.url);
  return runCloudflarePagesHandler(sitemapIndex, new Request(url, request));
};
