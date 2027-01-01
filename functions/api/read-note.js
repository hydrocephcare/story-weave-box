// A photo of a prescription or of a doctor's notes, explained. The photo goes to the reader and is not kept: nothing is written to a database or a log here.
import { mergeReads } from "../../src/health/noteRead.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const GATE = "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai";

export async function onRequestPost({ request, env }) {
  const from = request.headers.get("origin");
  if (from && !/^https:\/\/([a-z]+\.)?ompathstudy\.com$|^https:\/\/[a-z0-9-]+\.ompathstudy-main\.pages\.dev$|^http:\/\/localhost:\d+$/.test(from)) return json({ error: "Not allowed." }, 403);
  if (Number(request.headers.get("content-length") || 0) > 4_400_000) return json({ error: "That photo is too big." }, 413);
  let b; try { b = await request.json(); } catch { return json({ error: "No photo was received." }, 400); }
  const image = String(b?.image ?? "").replace(/^data:[^,]*,/, ""), mime = String(b?.mime ?? "");
  if (!/^image\/(jpeg|png|webp)$/.test(mime) || image.length < 2000) return json({ error: "Choose a photo first." }, 400);
  if (image.length > 4_200_000) return json({ error: "That photo is too big." }, 413);
  const ip = (request.headers.get("x-ompath-site") && request.headers.get("x-ompath-visitor")) || request.headers.get("cf-connecting-ip") || "unknown";
  try {
    const r = await fetch(GATE, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: env?.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP", "x-ompath-guest-ip": ip },
      body: JSON.stringify({ task: "public_read_note", image, mime }), signal: AbortSignal.timeout(95_000),
    });
    const a = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: a.message || "The reader is busy. Please try again in a few minutes." }, r.status);
    const result = mergeReads(a.reads?.[0], a.reads?.[1]);
    return result ? json({ result }) : json({ error: "This photo could not be read. Take it in daylight, flat, from straight above, with the whole paper in view." }, 422);
  } catch { return json({ error: "The reader did not answer. Please try again in a few minutes." }, 503); }
}
