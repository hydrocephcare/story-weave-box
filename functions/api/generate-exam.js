import handler from "../../api/_lib/generateExam.js";
import { runCloudflarePagesHandler } from "../_lib/cloudflare-pages-handler.js";

/** The exam generator is a server-side Neon writer; no database credentials reach the browser. */
export const onRequest = ({ request }) => runCloudflarePagesHandler(handler, request);
