import sitemapIndex from "../api/_lib/sitemap-index.js";
import { runCloudflarePagesHandler } from "./_lib/cloudflare-pages-handler.js";

export const onRequestGet = async ({ request }: { request: Request }): Promise<Response> => {
  return runCloudflarePagesHandler(sitemapIndex, request);
};
