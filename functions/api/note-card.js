import { pageCard, readyCards, registerUrl, topicKey } from "../../src/lib/sharePictures.js";

// The picture a shared link shows. Nothing is drawn here: the answer is always a finished file, best first:
//   a photo given in the address (news and stories), the page's own card, the picture this note, set or topic owns,
//   a card for its subject, a card for its kind of page.
const ALLOWED = /^https:\/\/(upload\.wikimedia\.org|www\.ompathstudy\.com|ompathstudy\.com|cdn\.ompathstudy\.com|strfwaqvxvkhjbqrwmla\.supabase\.co)\//i;
const DAY = 86400;

const registers = new Map();
const register = (origin, kind) => {
  if (!registers.has(kind)) registers.set(kind, fetch(new URL(`/pictures/${kind}.json`, origin), { signal: AbortSignal.timeout(4000) }).then((r) => { if (!r.ok) throw new Error("no register"); return r.json(); }).catch(() => { registers.delete(kind); return {}; }));
  return registers.get(kind);
};
/** The answer of another address when it really is a picture (the site answers a missing file with a page). */
async function picture(url) {
  try {
    const r = await fetch(url, { headers: { "user-agent": "OmpathStudy/1.0 (https://www.ompathstudy.com)" }, signal: AbortSignal.timeout(6000) });
    const type = (r.headers.get("content-type") || "").split(";")[0];
    if (!r.ok || !/^image\/(png|jpeg|webp)$/.test(type)) return null;
    return new Response(r.body, { headers: { "content-type": type, "x-robots-tag": "noindex", "x-content-type-options": "nosniff", "cache-control": `public, max-age=${DAY}, s-maxage=${7 * DAY}, stale-while-revalidate=${DAY}` } });
  } catch { return null; }
}

export const onRequestGet = async ({ request }) => {
  const q = new URL(request.url).searchParams;
  const ask = Object.fromEntries(["title", "kind", "unit", "host", "won"].map((k) => [k, q.get(k) || ""]));
  ask.title = ask.title.split(" | ")[0];
  const site = (name) => new URL(`/share/card/${name}.jpg`, request.url).href;
  const given = q.get("image") || "", [ownKind, ownKey] = (q.get("own") || "").split(":");
  // a subject photo in the address is an old way of asking for the subject's card
  if (ALLOWED.test(given) && !given.includes("/unit-img/")) { const r = await picture(given); if (r) return r; }
  if (!ask.host && !ask.won) {
    const [kind, key] = /^(article|mcq|flashcard|essay)$/.test(ownKind) && ownKey ? [ownKind, ownKey.slice(0, 12)] : /^topic$/i.test(ask.kind) ? ["topic", topicKey(ask.title)] : [];
    const own = kind ? registerUrl(((await register(request.url, kind))[key] || [])[0]) : "";
    if (own) { const r = await picture(own); if (r) return r; }
    if (!kind || kind === "topic") { const r = await picture(site(pageCard(ask))); if (r) return r; }
  }
  for (const name of readyCards(ask)) { const r = await picture(site(name)); if (r) return r; }
  return new Response(null, { status: 302, headers: { Location: new URL("/og-default.png", request.url).href, "Cache-Control": "no-store", "x-card-error": "no ready card" } });
};
