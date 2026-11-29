import handler from "../../api/_lib/image-proxy.js";
import { runCloudflarePagesHandler } from "../_lib/cloudflare-pages-handler.js";
export const onRequest = ({ request }) => runCloudflarePagesHandler(handler, request);
