import handler from "../../api/_lib/drive-notes.js";
import { runCloudflarePagesHandler } from "../_lib/cloudflare-pages-handler.js";
export const onRequest = ({ request }) => runCloudflarePagesHandler(handler, request);
