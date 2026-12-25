import handler from "../../api/_lib/oli.js";
import { runCloudflarePagesHandler } from "../_lib/cloudflare-pages-handler.js";

const run = ({ request }) => runCloudflarePagesHandler(handler, request);
export const onRequest = run;
export const onRequestPost = run;
export const onRequestOptions = run;
