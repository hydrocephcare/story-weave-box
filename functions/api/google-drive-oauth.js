import handler from "../../api/google-drive-oauth.js";
import { runCloudflarePagesHandler } from "../_lib/cloudflare-pages-handler.js";

export const onRequest = ({ request }) => runCloudflarePagesHandler(handler, request);
