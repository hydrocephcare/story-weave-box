import aiHandler from "../../api/ai.js";
import { runCloudflarePagesHandler } from "../_lib/cloudflare-pages-handler.js";

export const onRequest = ({ request }) => runCloudflarePagesHandler(aiHandler, request);
