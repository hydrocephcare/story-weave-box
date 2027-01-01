// Something failed in a visitor's browser. Kept for the administrator (Admin > Activity), never shown to anyone else. The page sends no name, no
// account and no search words, and the table stops growing at 400 reports an hour, so a broken page cannot fill the database.
import { neon } from "@neondatabase/serverless";
const cut = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export default async function clientError(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const body = req.body && typeof req.body === "object" ? req.body : {}, message = cut(body.message, 580), source = cut(body.source, 80) || "page";
  const from = String(req.headers.origin || "");
  if (!message || (from && !/^https:\/\/(?:[a-z0-9-]+\.)*ompathstudy(?:-main)?\.(?:com|pages\.dev)$/.test(from))) return res.status(204).end();
  const url = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (!url) return res.status(204).end();
  let extra = null; try { extra = JSON.stringify(body.extra ?? null).slice(0, 1500); JSON.parse(extra); } catch { extra = null; }
  try {
    await neon(url).query(
      `INSERT INTO public.client_errors (source, message, url, user_agent, extra)
       SELECT $1, $2, $3, $4, $5::jsonb WHERE (SELECT count(*) FROM public.client_errors WHERE created_at > now() - interval '1 hour') < 400
         AND NOT EXISTS (SELECT 1 FROM public.client_errors WHERE message = $2 AND url = $3 AND created_at > now() - interval '30 minutes')`,
      [source, message, cut(body.url, 300), cut(req.headers["user-agent"], 300), extra]);
  } catch (error) { console.error("[client-error]", error?.message); }
  return res.status(204).end();
}
