import handler from "../../api/source-pdf.js";
import { runCloudflarePagesHandler } from "../_lib/cloudflare-pages-handler.js";
export const onRequest = ({ request }) => runCloudflarePagesHandler(handler, request);
