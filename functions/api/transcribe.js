import aiHandler from "../../api/ai.js";
import { runCloudflarePagesHandler } from "../_lib/cloudflare-pages-handler.js";

export const onRequest = ({ request }) => {
  const url = new URL(request.url);
  url.pathname = "/api/ai";
  url.searchParams.set("task", "transcribe");
  const routed = new Request(url, request);
  return runCloudflarePagesHandler(aiHandler, routed);
};
