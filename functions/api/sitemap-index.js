import handler from "../../api/_lib/sitemap-index.js";
import { runCloudflarePagesHandler } from "../_lib/cloudflare-pages-handler.js";
export const onRequest = ({ request }) => runCloudflarePagesHandler(handler, request);
