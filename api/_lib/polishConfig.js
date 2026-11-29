import { randomBytes } from "node:crypto";
import { isAdmin } from "./adminAgent.js";
import { getPolishSql } from "./neonPolishStore.js";
import { supabaseAiEnv } from "./supabaseAiEnv.js";

const bearer = (req) => String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
const providerReadiness = async (req) => {
  const cloudflareGrok = Boolean(String(process.env.XAI_API_KEYS || process.env.XAI_API_KEY || "").trim());
  const cloudflareGemini = Boolean(String(process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || "").trim());
  let remote = null;
  try {
    const env = supabaseAiEnv(req);
    if (env.OMPATH_SUPABASE_AI_URL && env.OMPATH_SUPABASE_AI_TOKEN) {
      const token = String(env.OMPATH_SUPABASE_AI_TOKEN).replace(/^Bearer\s+/i, "");
      const authKind = env.OMPATH_SUPABASE_AI_AUTH_KIND === "github" ? "x-github-oidc" : "x-neon-authorization";
      const headers = { "Content-Type": "application/json", apikey: String(env.OMPATH_SUPABASE_AI_PUBLISHABLE_KEY || "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP") };
      headers[authKind] = token;
      if (authKind === "x-neon-authorization") headers.authorization = "Bearer " + token;
      const response = await fetch(env.OMPATH_SUPABASE_AI_URL, {
        method: "POST", headers, signal: AbortSignal.timeout(9000), body: JSON.stringify({ task: "provider_status" }),
      });
      if (response.ok) remote = (await response.json()).providers || null;
    }
  } catch {}
  const remoteGrok = Boolean(remote?.grok?.configured);
  const remoteGemini = Boolean(remote?.gemini?.configured);
  const grokReady = remoteGrok || cloudflareGrok;
  const geminiReady = remoteGemini || cloudflareGemini;
  return {
    grokReady, geminiReady, aiReady: grokReady && geminiReady,
    grokSource: remoteGrok ? "Supabase AI gateway" : cloudflareGrok ? "Cloudflare Pages" : "missing",
    geminiSource: remoteGemini ? "Supabase AI gateway" : cloudflareGemini ? "Cloudflare Pages" : "missing",
  };
};

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!(await isAdmin(bearer(req)))) return res.status(403).json({ error: "Administrator access required." });

  try {
    const sql = getPolishSql();
    if (req.method === "GET") {
      const rows = await sql.query("SELECT updated_at FROM public.polish_secret WHERE id=1 AND length(secret)>=24 LIMIT 1");
      const configured = rows.length > 0;
      return res.status(200).json({ configured, runtimeReady: configured, ...await providerReadiness(req), updatedAt: rows[0]?.updated_at || null });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    if (body.action !== "rotate") return res.status(400).json({ error: "Unknown polishing configuration action." });
    const key = randomBytes(32).toString("hex");
    await sql.query(
      "INSERT INTO public.polish_secret (id,secret,updated_at) VALUES (1,$1,now()) ON CONFLICT (id) DO UPDATE SET secret=EXCLUDED.secret,updated_at=now()",
      [key],
    );
    return res.status(200).json({ configured: true, runtimeReady: true, ...await providerReadiness(req), updatedAt: new Date().toISOString(), key });
  } catch (error) {
    console.error("[polish-config]", error instanceof Error ? error.message : String(error));
    return res.status(503).json({ error: "Could not update the polishing configuration in Neon." });
  }
}
