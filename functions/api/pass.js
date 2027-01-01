// Gives a signed-in reader the note that the health, courses and pulse sites read (functions/_lib/pass.js), and takes it back at sign-out.
import { verifyNeonToken } from "../../api/_lib/neonAdmin.js";
import { nextDb } from "../_lib/nextData.js";
import { fromUs, makePass, passCookies, whoIs } from "../_lib/pass.js";

const answer = (body, status = 200, cookies = []) => { const r = new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } }); for (const c of cookies) r.headers.append("set-cookie", c); return r; };
export async function onRequestGet({ request, env }) { return answer({ in: Boolean(await whoIs(request, env)) }); }
export async function onRequestPost({ request, env }) {
  if (!fromUs(request)) return answer({ error: "Not allowed." }, 403);
  const who = await verifyNeonToken(request.headers.get("authorization") || "");
  if (!who) return answer({ error: "Sign in first." }, 401);
  let name = "";
  try { const [row] = await nextDb(env).query('SELECT name FROM neon_auth."user" WHERE id = $1 LIMIT 1', [who.id]); name = String(row?.name || "").trim().split(/\s+/)[0]?.replace(/@.*/, "") ?? ""; } catch { /* the name is only a greeting */ }
  try { return answer({ ok: true }, 200, passCookies(request, await makePass(env, who.id), name)); } catch { return answer({ error: "Not available." }, 503); }
}
export async function onRequestDelete({ request }) { return fromUs(request) ? answer({ ok: true }, 200, passCookies(request, "")) : answer({ error: "Not allowed." }, 403); }
