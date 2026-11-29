import handler from "../../api/sitemap.js";
import { runCloudflarePagesHandler } from "../_lib/cloudflare-pages-handler.js";
export const onRequest = ({ request, params }) => {
  const url = new URL(request.url); url.searchParams.set("file", String(params.file || "all.xml"));
  return runCloudflarePagesHandler(handler, new Request(url, request));
};
