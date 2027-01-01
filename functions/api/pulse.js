// The opportunities of OmpathPulse. Reading: the open ones as data, or as a calendar that a phone subscribes to. Sending: a reader's suggestion, which
// nobody sees until the daily desk or an administrator has checked it.
import { groupsSent, linkKey, nextDb, published } from "../_lib/nextData.js";
import { previewOf } from "../_lib/linkPreview.js";
import { cleanLink, serviceOf, soundsMedical } from "../../src/next/links.js";
import { calendarEntries, calendarFile, fits, isOpen, matches } from "../../src/next/rules.js";

const json = (body, status = 200, cache = "no-store") => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache, "access-control-allow-origin": "*" } });
const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, n);

export async function onRequestGet({ request, env, waitUntil }) {
  const q = new URL(request.url).searchParams;
  if (q.get("groups")) { try { return json({ list: await groupsSent(env, waitUntil) }, 200, "public, max-age=120"); } catch { return json({ list: [] }); } }
  if (q.get("link")) { const url = cleanLink(clip(q.get("link"), 500)); return url ? json(await previewOf(url), 200, "public, max-age=3600") : json({ error: "The link is not complete." }, 400); }
  let list; try { list = await published(env, waitUntil); } catch { return json({ error: "Unavailable." }, 503); }
  if (q.get("calendar")) {
    const who = { country: clip(q.get("country"), 2).toUpperCase(), level: clip(q.get("level"), 12), course: clip(q.get("course"), 30) }, topics = clip(q.get("topics"), 200).split(",").filter(Boolean), only = clip(q.get("only"), 3000).split(",").filter(Boolean);
    const mine = list.filter((o) => isOpen(o) && (only.length ? only.includes(o.slug) : fits(o, who).ok && matches(o, { kind: clip(q.get("kind"), 20) }) && (!topics.length || topics.some((t) => (o.topics ?? []).includes(t)))));
    return new Response(calendarFile(mine.flatMap((o) => calendarEntries(o)), "OmpathPulse"), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'inline; filename="ompathpulse.ics"', "cache-control": "public, max-age=3600", "x-robots-tag": "noindex" } });
  }
  const slug = q.get("slug");
  if (slug) { const one = list.find((o) => o.slug === slug); return one ? json({ one }, 200, "public, max-age=60") : json({ error: "Not found." }, 404); }
  return json({ list: list.filter((o) => isOpen(o)) }, 200, "public, max-age=60");
}

export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return json({ error: "Not readable." }, 400); }
  if (b?.website) return json({ ok: true }); // a field people never see; only programs fill it in
  const title = clip(b?.title, 140), url = cleanLink(clip(b?.url, 500)), text = clip(b?.text, 3000), closes = clip(b?.closes, 10), poster = clip(b?.organiser, 120);
  if (title.length < 6) return json({ error: "Write the name of the event or opportunity." }, 400);
  if (clip(b?.url, 500) && !url) return json({ error: "The link is not complete. It begins with https://" }, 400);
  if (b?.kind === "group") {
    if (!url) return json({ error: "Add the link people use to join." }, 400);
    const seen = await previewOf(url).catch(() => ({}));
    if (!soundsMedical(title, text, seen.title, seen.text)) return json({ error: "We list health and medical groups only. Say in a few words what it is about and who it is for." }, 400);
    try {
      const db = nextDb(env), key = linkKey(url);
      const [{ n }] = await db`SELECT count(*)::int AS n FROM public.health_groups WHERE status = 'pending' AND created_at > now() - interval '1 day'`;
      if (n >= 60) return json({ error: "Many were sent today. Please try again tomorrow." }, 429);
      const made = await db`INSERT INTO public.health_groups (slug, name, about, platform, url, link_key, note) VALUES (${`sent-${crypto.randomUUID().slice(0, 13)}`}, ${title}, ${text.slice(0, 600)}, ${serviceOf(url).id}, ${url}, ${key}, ${clip([seen.title, seen.text].filter(Boolean).join(" | "), 400)}) ON CONFLICT DO NOTHING RETURNING id`;
      return json({ ok: true, ...(made.length ? {} : { known: "group" }) });
    } catch { return json({ error: "It could not be saved. Please try again in a minute." }, 503); }
  }
  if (!url && text.length < 40) return json({ error: "Add a link, or paste the whole message." }, 400);
  if (closes && !/^20\d\d-\d\d-\d\d$/.test(closes)) return json({ error: "The date is not readable." }, 400);
  try {
    const db = nextDb(env), key = url ? linkKey(url) : null;
    const [{ n }] = await db`SELECT count(*)::int AS n FROM public.opportunities WHERE status = 'pending' AND created_at > now() - interval '1 day'`;
    if (n >= 60) return json({ error: "Many were sent today. Please try again tomorrow." }, 429);
    if (key) { const [old] = await db`SELECT slug, status FROM public.opportunities WHERE link_key = ${key} LIMIT 1`; if (old) return json({ ok: true, known: old.status === "published" ? old.slug : "" }); }
    const slug = `sent-${crypto.randomUUID().slice(0, 13)}`;
    await db`INSERT INTO public.opportunities (slug, title, kind, organiser, summary, apply_url, source_url, link_key, closes_on, status, note) VALUES (${slug}, ${title}, 'conference', ${poster}, ${text}, ${url}, ${url}, ${key}, ${closes || null}, 'pending', 'sent by a reader')`;
    return json({ ok: true });
  } catch (e) { return json({ error: "It could not be saved. Please try again in a minute." }, 503); }
}
