import handler from "../../api/_lib/student-data.js";
import { runCloudflarePagesHandler } from "../_lib/cloudflare-pages-handler.js";

export const onRequest = ({ request }) => runCloudflarePagesHandler(handler, request);
