import { Buffer } from "node:buffer";
import satori, { init } from "satori/standalone";
import layoutWasm from "satori/layout.wasm";
import { Resvg } from "@cf-wasm/resvg/workerd";
import { noteCardTree } from "../../src/lib/noteCard.js";
import { registerUrl, screenFor, subjectPicture, wantsSubject } from "../../src/lib/sharePictures.js";

const ALLOWED = /^https:\/\/(upload\.wikimedia\.org|www\.ompathstudy\.com|ompathstudy\.com|cdn\.ompathstudy\.com|strfwaqvxvkhjbqrwmla\.supabase\.co)\//i;
let fontPromise, engine;

// The layout engine has to come as a ready module: Cloudflare does not let a page function compile one while it runs.
const startEngine = () => (engine ||= init(layoutWasm).catch((error) => { engine = null; throw error; }));

// The font is a file of the site itself, so a picture never depends on another company's server.
const loadFont = (origin) => (fontPromise ||= (async () => {
  const own = await fetch(new URL("/fonts/share-700.woff", origin), { signal: AbortSignal.timeout(8000) });
  if (!own.ok || /html/.test(own.headers.get("content-type") || "")) throw new Error(`No font for the picture (${own.status})`);
  return own.arrayBuffer();
})().catch((error) => { fontPromise = null; throw error; }));

const withTimeout = async (url, ms, init = {}) => {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
  return response;
};

async function asDataUri(url) {
  if (!ALLOWED.test(url)) return null;
  const response = await withTimeout(url, 4500, { headers: { "user-agent": "OmpathStudy/1.0 (https://www.ompathstudy.com)" } });
  const type = (response.headers.get("content-type") || "").split(";")[0];
  if (!response.ok || !/^image\/(png|jpeg)$/.test(type)) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > 2_500_000) return null;
  return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
}

const slugOf = (title) => String(title || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const registers = new Map();
const register = (origin, kind) => {
  if (!registers.has(kind)) registers.set(kind, fetch(new URL(`/pictures/${kind}.json`, origin), { signal: AbortSignal.timeout(4000) }).then((r) => { if (!r.ok) throw new Error("no register"); return r.json(); }).catch(() => { registers.delete(kind); return {}; }));
  return registers.get(kind);
};
/** The picture the page itself shows, from the picture register: a topic by its name, everything else by the start of its id. */
async function ownPicture(origin, kind, key) {
  const refs = (await register(origin, kind))[key] || [];
  const url = registerUrl(refs[0]);
  return url ? asDataUri(url).catch(() => null) : null;
}
/** A file of the site itself: a subject photo or a screen of a page. */
async function siteFile(origin, path) {
  try {
    const r = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(5000) });
    if (!r.ok || !/^image\/jpeg/.test(r.headers.get("content-type") || "")) return null;
    return `data:image/jpeg;base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
  } catch { return null; }
}
/** What goes on the card, best first: a picture given in the address, the page's own, its subject's photo, a screen of the page. */
async function pictureFor(origin, q, title) {
  const kind = q.get("kind") || "", given = q.get("image"), [ownKind, ownKey] = (q.get("own") || "").split(":");
  if (q.get("host") || q.get("won")) return {};
  if (given) { const image = await asDataUri(given).catch(() => null); if (image) return { image, fit: /\/unit-img\//.test(given) || /stor|news/i.test(kind) ? "cover" : "contain" }; }
  if (/^(article|mcq|flashcard|essay)$/.test(ownKind) && ownKey) { const image = await ownPicture(origin, ownKind, ownKey.slice(0, 12)); if (image) return { image }; }
  if (q.get("pic") === "wiki") { const image = (await ownPicture(origin, "topic", slugOf(title))) || (await topicPicture(title)); if (image) return { image }; }
  const subject = wantsSubject(kind) && (subjectPicture(title) || subjectPicture(q.get("unit")));
  if (subject) { const image = await siteFile(origin, `/unit-img/${subject}.jpg`); if (image) return { image, fit: "cover" }; }
  const { file, frame } = screenFor(kind, title);
  return { screen: await siteFile(origin, file), frame };
}

async function topicPicture(title) {
  try {
    const query = new URLSearchParams({ action: "query", format: "json", redirects: "1", titles: title, prop: "pageimages", piprop: "thumbnail", pithumbsize: "700" });
    const response = await withTimeout(`https://en.wikipedia.org/w/api.php?${query}`, 3500, { headers: { "user-agent": "OmpathStudy/1.0 (https://www.ompathstudy.com)" } });
    const data = await response.json();
    const src = Object.values(data?.query?.pages ?? {})[0]?.thumbnail?.source;
    return src ? await asDataUri(src) : null;
  } catch { return null; }
}

export const onRequestGet = async ({ request }) => {
  try {
    await startEngine();
    const url = new URL(request.url);
    const q = url.searchParams;
    const title = (q.get("title") || "").split(" | ")[0];
    const picture = await pictureFor(request.url, q, title);
    const tree = noteCardTree({
      title, year: q.get("year"), unit: q.get("unit"), kind: q.get("kind"), week: q.get("week"),
      blurb: q.get("blurb"), host: q.get("host"), code: q.get("code"), facts: q.get("facts"),
      won: q.get("won"), name: q.get("name"), score: q.get("score"), rank: q.get("rank"),
      of: q.get("of"), acc: q.get("acc"), ...picture,
    });
    const svg = await satori(tree, {
      width: 1200, height: 630,
      fonts: [{ name: "sans-serif", data: await loadFont(request.url), weight: 700, style: "normal" }],
    });
    const renderer = await Resvg.async(svg, { fitTo: { mode: "width", value: 1200 } });
    const png = renderer.render().asPng();
    return new Response(png, {
      status: 200,
      headers: {
        "content-type": "image/png",
        "x-robots-tag": "noindex",
        "cache-control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    console.error("[note-card]", error instanceof Error ? error.message : String(error));
    // the reason is in a header, so the health check can tell a broken picture maker from a real picture
    return new Response(null, { status: 302, headers: { Location: new URL("/og-default.png", request.url).href, "Cache-Control": "no-store", "x-card-error": String(error?.message || error).replace(/[^\x20-\x7e]/g, " ").slice(0, 160) } });
  }
};
