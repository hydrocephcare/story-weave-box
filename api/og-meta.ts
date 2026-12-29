import { PAGE_META, isKnownPath, isPrivatePath, searchTitle, LOCATION_LINKS } from "../src/lib/pageMeta.js";
import {
  SITE_URL, SITE_NAME, TITLE_SUFFIX, MIN_LIVE_LISTINGS,
  buildTitle, buildDescription, buildListingDescription, buildServiceDescription,
  cleanPublicSlug, slugify, truncate, truncateDescription, keywords, canonical,
} from "../src/lib/seo.js";

const ORIGIN = SITE_URL;
const OG_FALLBACK_IMAGE = `${ORIGIN}/og-default.jpg`;
const GEO_KEYWORDS = "Kenya, Nairobi, Mombasa, Nakuru, Kisumu, Eldoret, Thika, call girls Kenya, Kenya escorts, adult companionship Kenya";

const SHARE_HOSTS = new Set(["escortshot.co.ke", "www.escortshot.co.ke", "cdn.escortshot.co.ke"]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UUID_PREFIX_REGEX = /^([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})-(.+)$/i;

const NEON_DATA_API_URL =
  process.env.NEON_DATA_API_URL ||
  process.env.VITE_NEON_DATA_API_URL ||
  "https://ep-dry-haze-benks3ew.apirest.c-9.us-east-2.aws.neon.tech/neondb/rest/v1";

/** The share card for a page (/api/escort-card): its own photo when it has one, otherwise a card carrying the name and the town. */
function cardUrl(title: unknown, place: unknown, kind: string, blurb = "", image = ""): string {
  const p = new URLSearchParams({
    title: String(title || "Kenya escorts").slice(0, 110),
    kind,
  });
  if (place) p.set("place", String(place).slice(0, 40));
  if (blurb) p.set("blurb", String(blurb).replace(/\s+/g, " ").slice(0, 130));
  if (image) p.set("image", image);
  return `${ORIGIN}/api/escort-card?${p.toString()}`;
}

/** A photo good enough to be the share image: on our own hosts, https, and not a placeholder, icon or generic upload name. */
function goodShareImage(...urls: unknown[]): string {
  for (const value of urls) {
    const url = String(value || "");
    if (!/^https:\/\//.test(url)) continue;
    let parsed: URL;
    try { parsed = new URL(url); } catch { continue; }
    if (!SHARE_HOSTS.has(parsed.hostname)) continue;
    if (!/\.(?:jpe?g|png|webp)$/i.test(parsed.pathname)) continue;
    const file = decodeURIComponent(parsed.pathname.split("/").pop() || "").toLowerCase();
    if (/^(logo|icon|default|placeholder|blank|noimage)/.test(file)) continue;
    return url;
  }
  return "";
}

function isCrawler(userAgent: string | null): boolean {
  const ua = (userAgent || "").toLowerCase();
  if (!ua) return false;
  return (
    ua.includes("bot") ||
    ua.includes("crawl") ||
    ua.includes("spider") ||
    ua.includes("escortshot-audit") ||
    // Google fetchers that do NOT contain "bot". Without these, Google-InspectionTool
    // gets the JS shell while Googlebot gets the rendered page, which is exactly what
    // produces "Google chose a different canonical" in Search Console.
    ua.includes("inspectiontool") ||
    ua.includes("googleother") ||
    ua.includes("google-safety") ||
    ua.includes("google-extended") ||
    ua.includes("mediapartners-google") ||
    ua.includes("facebookexternalhit") ||
    ua.includes("whatsapp") ||
    ua.includes("telegram") ||
    ua.includes("discord") ||
    ua.includes("slack") ||
    ua.includes("linkedin") ||
    ua.includes("twitter") ||
    ua.includes("prerender") ||
    ua.includes("google") ||
    ua.includes("bing") ||
    ua.includes("yandex") ||
    ua.includes("semrush") ||
    ua.includes("ahrefs") ||
    ua.includes("screaming")
  );
}

function cleanForMetaSnippet(input: string): string {
  if (!input) return "";
  return input
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^(summary|introduction|overview|about|note)[:\s]*/i, "")
    .replace(/[*_`>|]/g, " ")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function to160(input: string): string {
  const s = cleanForMetaSnippet(input);
  if (!s) return "";
  return s.length <= 160 ? s : `${s.slice(0, 157).trimEnd()}...`;
}

function toMetaTitle(input: string, fallback = "Kenya Escorts"): string {
  const clean = cleanForMetaSnippet(input || fallback)
    .replace(/\s*[|–—]\s*Escorts?\s*Hot\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim() || fallback;
  if (clean.length <= 62) return clean;
  const cut = clean.slice(0, 62);
  return cut.slice(0, Math.max(30, cut.lastIndexOf(" "))).replace(/[\s,:;&–—]+$/, "");
}

function toMetaDescription(input: string, fallback: string): string {
  const clean = cleanForMetaSnippet(input || fallback).replace(/\s*[-–—]{2,}\s*/g, " — ").trim();
  const value = clean.length >= 50 ? clean : fallback;
  if (value.length <= 155) return value;
  const head = value.slice(0, 155);
  const stop = Math.max(head.lastIndexOf(". "), head.lastIndexOf("? "), head.lastIndexOf("! "));
  return stop >= 90
    ? head.slice(0, stop + 1)
    : `${value.slice(0, 152).replace(/\s+\S*$/, "").replace(/[\s,:;–—]+$/, "")}...`;
}

function htmlEscape(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function extractUuidFromParam(value?: string | null): string | null {
  const v = String(value || "").trim();
  if (!v) return null;
  if (UUID_REGEX.test(v)) return v;
  const m = v.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:-|$)/i);
  return m?.[1] || null;
}

function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === "/") end -= 1;
  return value.slice(0, end);
}

async function sbFetch(table: string, params: string) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(table)) throw new Error("Invalid metadata table.");
  const url = `${trimTrailingSlashes(NEON_DATA_API_URL)}/${table}?${new URLSearchParams(params).toString()}`;
  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 240);
    throw new Error(`Neon metadata query failed on ${table} (${response.status}): ${detail}`);
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

/* ---------------------------------------------------------------- content lookups */

type LocationRow = {
  id: string;
  name: string;
  slug: string;
  county: string | null;
  kind: "county" | "town" | "suburb";
  parent_slug: string | null;
  intro: string | null;
  title_pattern: number | null;
  description_pattern: number | null;
  updated_at: string | null;
};

type ServiceRow = { id: string; name: string; slug: string; title_pattern: number | null; description_pattern: number | null };

type ListingRow = {
  id: string;
  name: string;
  slug: string;
  age: number | null;
  location_slug: string;
  services: string[] | null;
  description: string | null;
  photo_url: string | null;
  updated_at: string | null;
  place: string;
  place_slug: string;
  county: string | null;
};

async function fetchLocation(slug: string): Promise<LocationRow | null> {
  const rows = await sbFetch(
    "locations",
    `select=id,name,slug,county,kind,parent_slug,intro,title_pattern,description_pattern,updated_at&slug=eq.${encodeURIComponent(slug)}&published=eq.true&limit=1`,
  );
  return (rows[0] as LocationRow) || null;
}

async function fetchService(slug: string): Promise<ServiceRow | null> {
  const rows = await sbFetch(
    "services",
    `select=id,name,slug,title_pattern,description_pattern&slug=eq.${encodeURIComponent(slug)}&published=eq.true&limit=1`,
  );
  return (rows[0] as ServiceRow) || null;
}

async function fetchListing(param: string): Promise<ListingRow | null> {
  const decoded = decodeURIComponent(param).trim().toLowerCase();
  const cols =
    "id,name,slug,age,location_slug,services,description,photo_url,updated_at";

  const shape = (row: Record<string, unknown>, loc: Record<string, unknown>): ListingRow => ({
    ...(row as unknown as ListingRow),
    place: String(loc.name || ""),
    place_slug: String(loc.slug || ""),
    county: (loc.county as string) || null,
  });

  const hydrate = async (row: Record<string, unknown> | undefined | null) => {
    if (!row) return null;
    const locs = await sbFetch("locations", `select=name,slug,county&slug=eq.${encodeURIComponent(String(row.location_slug))}&limit=1`);
    if (!locs[0]) return null;
    return shape(row, locs[0]);
  };

  const bySlug = await sbFetch("listings", `select=${cols}&slug=eq.${encodeURIComponent(decoded)}&status=eq.published&limit=1`);
  const direct = await hydrate(bySlug[0]);
  if (direct) return direct;

  // legacy {uuid}-{slug} links
  const prefixed = decoded.match(UUID_PREFIX_REGEX);
  if (prefixed) {
    const byId = await sbFetch("listings", `select=${cols}&id=eq.${encodeURIComponent(prefixed[1])}&status=eq.published&limit=1`);
    const hit = await hydrate(byId[0]);
    if (hit) return hit;
  }

  if (UUID_REGEX.test(decoded)) {
    const byId = await sbFetch("listings", `select=${cols}&id=eq.${encodeURIComponent(decoded)}&status=eq.published&limit=1`);
    return await hydrate(byId[0]);
  }

  return null;
}

/** How many live listings sit under a location: the location itself, plus its children when it is a county. */
async function countListings(location: LocationRow): Promise<number> {
  if (location.kind === "county") {
    const children = await sbFetch("locations", `select=slug&parent_slug=eq.${encodeURIComponent(location.slug)}&published=eq.true&limit=500`);
    const slugs = [location.slug, ...children.map((c: { slug: string }) => c.slug)];
    const inList = slugs.map((s) => `"${s.replace(/"/g, "")}"`).join(",");
    const rows = await sbFetch("listings", `select=id&location_slug=in.(${encodeURIComponent(inList)})&status=eq.published&limit=1000`);
    return rows.length;
  }
  const rows = await sbFetch("listings", `select=id&location_slug=eq.${encodeURIComponent(location.slug)}&status=eq.published&limit=1000`);
  return rows.length;
}

async function countServiceListings(serviceSlug: string): Promise<number> {
  const rows = await sbFetch("listing_services", `select=listing_id&service_slug=eq.${encodeURIComponent(serviceSlug)}&limit=1000`);
  return rows.length;
}

async function listingsFor(locationSlug: string, limit = 24): Promise<{ name: string; slug: string; photo_url: string | null }[]> {
  return await sbFetch(
    "listings",
    `select=name,slug,photo_url&location_slug=eq.${encodeURIComponent(locationSlug)}&status=eq.published&order=updated_at.desc&limit=${limit}`,
  );
}

async function childTowns(countySlug: string): Promise<{ name: string; slug: string }[]> {
  return await sbFetch(
    "locations",
    `select=name,slug&parent_slug=eq.${encodeURIComponent(countySlug)}&kind=eq.town&published=eq.true&order=name.asc&limit=100`,
  );
}

async function suburbsOf(townSlug: string): Promise<{ name: string; slug: string }[]> {
  return await sbFetch(
    "locations",
    `select=name,slug&parent_slug=eq.${encodeURIComponent(townSlug)}&kind=eq.suburb&published=eq.true&order=name.asc&limit=100`,
  );
}

async function countiesWithListings(): Promise<{ name: string; slug: string }[]> {
  const rows = await sbFetch("locations", `select=name,slug&kind=eq.county&published=eq.true&order=name.asc&limit=60`);
  const live: { name: string; slug: string }[] = [];
  for (const row of rows) {
    const kids = await childTowns(row.slug);
    const slugs = [row.slug, ...kids.map((k) => k.slug)];
    const inList = slugs.map((s) => `"${s}"`).join(",");
    const hits = await sbFetch("listings", `select=id&location_slug=in.(${encodeURIComponent(inList)})&status=eq.published&limit=1`);
    if (hits.length) live.push(row);
  }
  return live;
}

/* ---------------------------------------------------------------- legacy redirects */

const STOP_WORDS = new Set(["the", "and", "for", "with", "from", "escort", "escorts", "call", "girl", "girls", "in", "kenya", "nairobi"]);

// old flat addresses that must land on the current structure
const LEGACY_PLACE_PATHS = new Map<string, string>([
  ["/nairobi-escorts", "/escorts/nairobi"],
  ["/escorts-in-nairobi", "/escorts/nairobi"],
  ["/mombasa-escorts", "/escorts/mombasa"],
  ["/escorts-in-mombasa", "/escorts/mombasa"],
  ["/thika-escorts", "/escorts/thika"],
  ["/nakuru-escorts", "/escorts/nakuru"],
  ["/kisumu-escorts", "/escorts/kisumu"],
  ["/eldoret-escorts", "/escorts/eldoret"],
  ["/malindi-escorts", "/escorts/malindi"],
  ["/naivasha-escorts", "/escorts/naivasha"],
  ["/nyeri-escorts", "/escorts/nyeri"],
  ["/machakos-escorts", "/escorts/machakos"],
  ["/westlands-escorts", "/escorts/nairobi/westlands"],
  ["/kilimani-escorts", "/escorts/nairobi/kilimani"],
  ["/kileleshwa-escorts", "/escorts/nairobi/kileleshwa"],
  ["/karen-escorts", "/escorts/nairobi/karen"],
  ["/nyali-escorts", "/escorts/mombasa/nyali"],
  ["/bamburi-escorts", "/escorts/mombasa/bamburi"],
  ["/listings", "/browse"],
  ["/categories", "/services"],
  ["/towns", "/locations"],
  ["/counties", "/escorts"],
]);

function tokenScore(target: string, candidate: string): number {
  const a = new Set(String(target || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).filter((t) => t.length > 2 && !STOP_WORDS.has(t)));
  const b = new Set(String(candidate || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).filter((t) => t.length > 2 && !STOP_WORDS.has(t)));
  if (!a.size || !b.size) return 0;
  let overlap = 0;
  a.forEach((t) => { if (b.has(t)) overlap++; });
  return (2 * overlap) / (a.size + b.size);
}

/** A renamed listing: find the closest live slug, but only redirect on a confident match. */
async function closestLiveListing(param: string): Promise<string | null> {
  const rows = await sbFetch("listings", "select=id,name,slug&status=eq.published&limit=1500");
  let best: string | null = null;
  let score = 0;
  for (const row of rows) {
    const next = Math.max(tokenScore(param, row.slug || ""), tokenScore(param, row.name || ""));
    if (next > score) { best = row.slug; score = next; }
  }
  return best && score >= 0.72 ? `/escort/${cleanPublicSlug(best)}` : null;
}

function permanentRedirect(path: string): Response {
  return new Response(null, {
    status: 301,
    headers: { location: `${ORIGIN}${path}`, "cache-control": "public, max-age=3600, stale-while-revalidate=86400" },
  });
}

function redirectOrGone(path: string | null, hub: string, self = ""): Response {
  if (path && path !== self) return permanentRedirect(path);
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><title>Listing removed | ${SITE_NAME}</title></head><body><h1>This listing has been removed</h1><p>The companion may have stopped advertising or the profile was merged. Browse live profiles on <a href="${ORIGIN}${hub}">${SITE_NAME}</a>.</p></body></html>`,
    {
      status: 410,
      headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex, follow", "cache-control": "public, max-age=3600" },
    },
  );
}

/* ---------------------------------------------------------------- robots and document */

function isNoindexPath(path: string): boolean {
  const clean = (path || "/").split("?")[0].replace(/\/+$/, "") || "/";
  if (isPrivatePath(clean)) return true;
  const parts = clean.split("/").filter(Boolean);
  // filtered and sorted listing views duplicate the parent page
  if (parts[0] === "browse" && parts.length > 1) return true;
  if (parts[0] === "escorts" && parts.includes("page")) return true;
  return false;
}

function robotsFor(path: string, thin: boolean): string {
  if (thin) return "noindex,follow";
  if (isNoindexPath(path)) return "noindex,follow";
  return "index,follow,max-image-preview:large";
}

function buildHtml(opts: {
  title: string;
  description: string;
  url: string;
  ogImage: string;
  robots: string;
  keywords?: string;
  type?: string;
  schemaJson?: string;
  bodyExtra?: string;
}) {
  const title = htmlEscape(opts.title);
  const desc = htmlEscape(opts.description);
  const url = htmlEscape(opts.url);
  const img = htmlEscape(opts.ogImage);
  const keywordsTag = opts.keywords ? htmlEscape(opts.keywords) : "";
  const bodyExtra = opts.bodyExtra ? opts.bodyExtra.slice(0, 600000) : "";

  return `<!doctype html>
<html lang="en-KE">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <meta name="description" content="${desc}" />
    <meta name="robots" content="${opts.robots}" />
    ${keywordsTag ? `<meta name="keywords" content="${keywordsTag}" />` : ""}
    <link rel="canonical" href="${url}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:type" content="${opts.type || "website"}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${img}" />
    <meta property="og:image:secure_url" content="${img}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${title}" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:locale" content="en_KE" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${desc}" />
    <meta name="twitter:image" content="${img}" />
    ${opts.schemaJson ? `<script type="application/ld+json">${opts.schemaJson}</script>` : ""}
    <style>body{max-width:840px;margin:36px auto;padding:0 18px;font:17px/1.65 system-ui,-apple-system,sans-serif;color:#17171a}a{color:#b3123c}h1{font-size:2rem;line-height:1.15}h2{font-size:1.15rem;margin-top:1.8rem}small{color:#5c5c66}ul.profiles{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px}ul.profiles li{border:1px solid #e6e6ea;border-radius:10px;padding:10px}ul.profiles img{width:100%;height:150px;object-fit:cover;border-radius:6px}</style>
  </head>
  <body>
    <header><a href="/" style="font-weight:700;font-size:20px;text-decoration:none">${SITE_NAME}</a></header>
    <h1>${title}</h1>
    <p>${desc}</p>
    ${bodyExtra}
    <nav aria-label="Site links"><a href="/">Home</a> <a href="/browse">Browse</a> <a href="/locations">Locations</a> <a href="/escorts">Counties</a> <a href="/services">Services</a> <a href="/blog">Guides</a></nav>
    <p><small><a href="${url}">View on ${SITE_NAME}</a> · Website by <a href="https://www.kenyaadverts.co.ke/">KenyaAdverts</a></small></p>
  </body>
</html>`;
}

function notFound(path: string): Response {
  const html = buildHtml({
    title: `Page not found | ${SITE_NAME}`,
    description: "There is nothing at this address. Browse Kenya escorts by town, by service or by county.",
    url: `${ORIGIN}${path}`,
    ogImage: OG_FALLBACK_IMAGE,
    robots: "noindex,follow",
    bodyExtra: `<p><a href="/locations">All locations</a> · <a href="/browse">All listings</a></p>`,
  });
  return new Response(html, {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex, follow", "cache-control": "public, max-age=300" },
  });
}

/* ---------------------------------------------------------------- handler */

export default async function handler(req: Request): Promise<Response> {
  const ua = req.headers.get("user-agent");
  const url = new URL(req.url);
  const originalPath = url.searchParams.get("path") || "/";

  // Canonicalise trailing slashes before rendering. Query strings stay for app behaviour
  // and are stripped from the canonical URL.
  const requestedPath = originalPath.split("?")[0];
  const normalizedPath = requestedPath.length > 1 ? requestedPath.replace(/\/+$/, "") : "/";

  if (requestedPath !== normalizedPath && isCrawler(ua)) return permanentRedirect(normalizedPath);

  if (isCrawler(ua) && !isKnownPath(normalizedPath)) {
    // a home-page copy here would be indexed as a duplicate of "/"
    const legacy = LEGACY_PLACE_PATHS.get(normalizedPath);
    if (legacy) return permanentRedirect(legacy);
    if (normalizedPath.startsWith("/listing/")) {
      const slug = normalizedPath.slice("/listing/".length);
      return redirectOrGone(await closestLiveListing(slug).catch(() => null), "/browse", normalizedPath);
    }
    return notFound(normalizedPath);
  }

  if (!isCrawler(ua)) {
    // Legacy variants collapse for every client, not only crawlers: a client-side
    // replaceState is invisible to Google and those URLs stay indexed as duplicates.
    const legacy = LEGACY_PLACE_PATHS.get(normalizedPath);
    if (legacy) return permanentRedirect(legacy);

    const parts = normalizedPath.split("/").filter(Boolean);
    if (parts[0] === "escort" && parts[1]) {
      const legacySlug = cleanPublicSlug(parts[1]);
      if (legacySlug !== parts[1].toLowerCase()) {
        const target = await closestLiveListing(parts[1]).catch(() => null);
        if (target && target !== normalizedPath) return permanentRedirect(target);
      }
    }
    return Response.redirect(new URL(originalPath, url.origin).toString(), 307);
  }

  if (isNoindexPath(normalizedPath)) {
    const html = buildHtml({
      title: `${SITE_NAME} – Kenya Escorts & Call Girls`,
      description: "Browse verified Kenya escorts and call girls by town and by service.",
      url: `${ORIGIN}${normalizedPath}`,
      ogImage: OG_FALLBACK_IMAGE,
      robots: "noindex,follow",
    });
    return new Response(html, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex, follow", "cache-control": "public, max-age=300" },
    });
  }

  try {
    const absoluteUrl = `${ORIGIN}${normalizedPath}`;
    const parts = normalizedPath.split("/").filter(Boolean);
    const section = parts[0] || "";
    const param = parts[1] || "";
    const sub = parts[2] || "";

    let title = `${SITE_NAME} – Kenya Escorts & Call Girls`;
    let description = "Verified Kenya escorts and call girls, town by town, with photos, services and direct contact.";
    let ogImage = OG_FALLBACK_IMAGE;
    let kw = `kenya escorts, kenya call girls, ${GEO_KEYWORDS}`;
    let type = "website";
    let schemaJson = "";
    let bodyExtra = "";
    let thinPage = false;

    /* -------------------------------------------------- fixed pages */
    if (PAGE_META[normalizedPath]) {
      const page = PAGE_META[normalizedPath];
      title = page.title;
      description = page.description;
      kw = `${SITE_NAME}, kenya escorts, ${normalizedPath.replace(/\//g, " ").trim()}, ${GEO_KEYWORDS}`;
      schemaJson = JSON.stringify({
        "@context": "https://schema.org",
        "@type": normalizedPath === "/" ? "WebSite" : "CollectionPage",
        name: title,
        description,
        url: absoluteUrl,
        inLanguage: "en-KE",
        isPartOf: { "@type": "WebSite", name: SITE_NAME, url: ORIGIN },
        publisher: { "@type": "Organization", name: SITE_NAME, url: ORIGIN },
        ...(normalizedPath === "/"
          ? {
              potentialAction: {
                "@type": "SearchAction",
                target: `${ORIGIN}/browse?q={search_term_string}`,
                "query-input": "required name=search_term_string",
              },
            }
          : {}),
      });

      const label = (path: string) => (PAGE_META[path]?.title || path.replace(/^\//, "")).replace(/\s*\|.*$/, "");
      bodyExtra =
        (page.text || []).map((t: string) => `<p>${htmlEscape(t)}</p>`).join("") +
        `<section><h2>Go on to</h2><ul>${page.links
          .filter((path: string) => path !== normalizedPath)
          .map((path: string) => `<li><a href="${htmlEscape(path)}">${htmlEscape(label(path))}</a></li>`)
          .join("")}</ul></section>`;

      if (normalizedPath === "/") {
        const counties = await countiesWithListings();
        if (counties.length) {
          bodyExtra += `<section><h2>Counties</h2><ul>${counties
            .map((c) => `<li><a href="/escorts/${c.slug}">Escorts in ${htmlEscape(c.name)}</a></li>`)
            .join("")}</ul></section>`;
        }
      }
      if (normalizedPath === "/escorts" || normalizedPath === "/locations") {
        const counties = await countiesWithListings();
        bodyExtra += counties.length
          ? `<section><h2>Counties with live listings</h2><ul>${counties
              .map((c) => `<li><a href="/escorts/${c.slug}">${htmlEscape(c.name)} escorts</a></li>`)
              .join("")}</ul></section>`
          : `<p>Counties appear here as listings are added.</p>`;
      }
      if (normalizedPath === "/browse") {
        const newest = await sbFetch("listings", "select=name,slug,photo_url&status=eq.published&order=updated_at.desc&limit=24");
        bodyExtra += newest.length
          ? `<section><h2>Newest profiles</h2><ul class="profiles">${newest
              .map((l: { name: string; slug: string; photo_url: string | null }) =>
                `<li><a href="/escort/${l.slug}">${l.photo_url ? `<img src="${htmlEscape(l.photo_url)}" alt="${htmlEscape(l.name)}" loading="lazy">` : ""}${htmlEscape(l.name)}</a></li>`)
              .join("")}</ul></section>`
          : `<p>No live listings yet.</p>`;
      }
    }

    /* -------------------------------------------------- county / town / suburb */
    else if (section === "escorts" && param) {
      const location = await fetchLocation(param);
      if (!location) return notFound(normalizedPath);

      const isSuburb = location.kind === "suburb" && !!location.parent_slug;
      if (isSuburb && location.parent_slug !== param) return notFound(normalizedPath);

      const canonicalPath = isSuburb ? `/escorts/${location.parent_slug}/${location.slug}` : `/escorts/${location.slug}`;
      if (canonicalPath !== normalizedPath) return permanentRedirect(canonicalPath);

      let cityName = "";
      if (isSuburb) {
        const city = await fetchLocation(location.parent_slug!);
        if (!city) return notFound(normalizedPath);
        cityName = city.name;
      }

      const live = await countListings(location);
      thinPage = live < MIN_LIVE_LISTINGS;

      const vars = {
        place: location.name,
        county: location.county || undefined,
        suburb: isSuburb ? location.name : undefined,
        city: cityName || undefined,
      };
      const kind = isSuburb ? "suburb" : "town";

      title = buildTitle(kind, vars, location.title_pattern);
      description = buildDescription(kind, vars, location.description_pattern);
      if (location.intro) description = truncateDescription(cleanForMetaSnippet(location.intro));

      const rows = await listingsFor(location.slug, 24);
      const photo = goodShareImage(...rows.map((r) => r.photo_url));
      ogImage = photo || cardUrl(
        isSuburb ? `${location.name} escorts` : `${location.name} escorts and call girls`,
        isSuburb ? cityName : location.county,
        isSuburb ? "Suburb" : "Town",
        description,
      );

      kw = `${location.name} escorts, ${location.name} call girls, escorts in ${location.name}${location.county ? `, ${location.county} escorts` : ""}, ${GEO_KEYWORDS}`;
      schemaJson = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: title,
        description,
        url: absoluteUrl,
        inLanguage: "en-KE",
        about: {
          "@type": "Place",
          name: isSuburb ? `${location.name}, ${cityName}` : location.name,
          ...(location.county ? { address: { "@type": "PostalAddress", addressRegion: location.county, addressCountry: "KE" } } : {}),
        },
        isPartOf: { "@type": "WebSite", name: SITE_NAME, url: ORIGIN },
      });

      const townList = location.kind === "county" ? await childTowns(location.slug) : [];
      const subList = !isSuburb && location.kind === "town" ? await suburbsOf(location.slug) : [];

      bodyExtra =
        `<p>${htmlEscape(description)}</p>` +
        (rows.length
          ? `<h2>Live profiles in ${htmlEscape(location.name)}</h2><ul class="profiles">${rows
              .map((r) => `<li><a href="/escort/${r.slug}">${r.photo_url ? `<img src="${htmlEscape(r.photo_url)}" alt="${htmlEscape(r.name)}" loading="lazy">` : ""}${htmlEscape(r.name)}</a></li>`)
              .join("")}</ul>`
          : `<p>No live profiles in ${htmlEscape(location.name)} yet.</p>`) +
        (townList.length
          ? `<h2>Towns in ${htmlEscape(location.name)}</h2><ul>${townList
              .map((t) => `<li><a href="/escorts/${t.slug}">${htmlEscape(t.name)} escorts</a></li>`)
              .join("")}</ul>`
          : "") +
        (subList.length
          ? `<h2>Areas in ${htmlEscape(location.name)}</h2><ul>${subList
              .map((s) => `<li><a href="/escorts/${location.slug}/${s.slug}">${htmlEscape(s.name)} escorts</a></li>`)
              .join("")}</ul>`
          : "") +
        (isSuburb
          ? `<p><a href="/escorts/${location.parent_slug}">All ${htmlEscape(cityName)} escorts</a></p>`
          : `<p><a href="/locations">All locations</a> · <a href="/services">Browse by service</a></p>`);
    }

    /* -------------------------------------------------- service */
    else if (section === "services" && param) {
      const service = await fetchService(param);
      if (!service) return notFound(normalizedPath);

      const live = await countServiceListings(service.slug);
      thinPage = live < MIN_LIVE_LISTINGS;

      const vars = { service: service.name, place: "Kenya" };
      title = buildTitle("service", vars, service.title_pattern);
      description = buildDescription("service", vars, service.description_pattern);

      ogImage = cardUrl(`${service.name} escorts in Kenya`, "Kenya", "Service", description);
      kw = `${service.name} kenya, ${service.name} escorts, ${service.name} nairobi, ${GEO_KEYWORDS}`;
      schemaJson = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: title,
        description,
        url: absoluteUrl,
        isPartOf: { "@type": "WebSite", name: SITE_NAME, url: ORIGIN },
      });
      bodyExtra = `<p>${htmlEscape(description)}</p><p><a href="/services">All services</a> · <a href="/locations">Browse by town</a></p>`;
    }

    /* -------------------------------------------------- listing */
    else if (section === "escort" && param) {
      const listing = await fetchListing(param);
      if (!listing) return redirectOrGone(await closestLiveListing(param).catch(() => null), "/browse", normalizedPath);

      const canonicalPath = `/escort/${cleanPublicSlug(listing.slug)}`;
      if (canonicalPath !== normalizedPath) return permanentRedirect(canonicalPath);

      const services = Array.isArray(listing.services) ? listing.services.filter(Boolean).slice(0, 4) : [];
      const vars = { name: listing.name, age: listing.age, place: listing.place, county: listing.county || undefined, services };

      title = searchTitle(listing.name, services[0], "listing");
      description = listing.description
        ? toMetaDescription(listing.description, buildListingDescription(vars))
        : buildListingDescription(vars);

      thinPage = !listing.photo_url;
      ogImage = goodShareImage(listing.photo_url) || cardUrl(listing.name, listing.place, "Profile", description);
      kw = `${listing.name}, ${listing.place} escorts, ${services.join(", ")}, ${GEO_KEYWORDS}`;
      type = "profile";
      schemaJson = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "ProfilePage",
        url: absoluteUrl,
        dateModified: listing.updated_at || undefined,
        mainEntity: {
          "@type": "Person",
          name: listing.name,
          ...(listing.age ? { age: listing.age } : {}),
          image: listing.photo_url || undefined,
          description: description,
          address: {
            "@type": "PostalAddress",
            addressLocality: listing.place,
            ...(listing.county ? { addressRegion: listing.county } : {}),
            addressCountry: "KE",
          },
          ...(services.length ? { knowsAbout: services } : {}),
        },
      });
      bodyExtra =
        `<p>${htmlEscape(description)}</p>` +
        (services.length ? `<h2>Services</h2><ul>${services.map((s) => `<li>${htmlEscape(s)}</li>`).join("")}</ul>` : "") +
        `<p><a href="/escorts/${listing.place_slug}">More escorts in ${htmlEscape(listing.place)}</a></p>`;
    }

    /* -------------------------------------------------- guide */
    else if (section === "blog" && param) {
      const slug = decodeURIComponent(param).trim().toLowerCase();
      const rows = await sbFetch(
        "blog_posts",
        `select=id,title,slug,excerpt,body,cover_image_url,published_at,updated_at&slug=eq.${encodeURIComponent(slug)}&published=eq.true&limit=1`,
      );
      const post = rows[0];
      if (!post) return redirectOrGone(null, "/blog", normalizedPath);

      const canonicalPath = `/blog/${cleanPublicSlug(post.slug || post.title)}`;
      if (canonicalPath !== normalizedPath) return permanentRedirect(canonicalPath);

      title = toMetaTitle(post.title, `${SITE_NAME} Guides`);
      description = toMetaDescription(post.excerpt || cleanForMetaSnippet(post.body || ""), `A guide from ${SITE_NAME} on Kenya's escort scene.`);
      ogImage = goodShareImage(post.cover_image_url) || cardUrl(post.title, "Guide", "Guide", description);
      kw = `${post.title}, kenya escort guide, ${GEO_KEYWORDS}`;
      type = "article";
      schemaJson = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Article",
        headline: title,
        description,
        image: ogImage,
        url: absoluteUrl,
        datePublished: post.published_at,
        dateModified: post.updated_at || post.published_at,
        author: { "@type": "Organization", name: SITE_NAME },
        publisher: { "@type": "Organization", name: SITE_NAME, logo: { "@type": "ImageObject", url: OG_FALLBACK_IMAGE } },
      });
      bodyExtra = `<article><p>${htmlEscape(description)}</p>${String(post.body || "")
        .slice(0, 60000)
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .split(/(?<=\.)\s+/)
        .reduce((acc: string[], sentence: string, i: number) => (i && i % 4 === 0 ? [...acc, "</p><p>"] : acc, acc), [] as string[])
        .join(" ")}</article>`;
    }

    /* -------------------------------------------------- nothing matched */
    else {
      return notFound(normalizedPath);
    }

    const robots = robotsFor(normalizedPath, thinPage);
    const html = buildHtml({ title, description, url: absoluteUrl, ogImage, robots, keywords: kw, type, schemaJson, bodyExtra });

    return new Response(html, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=300, s-maxage=900, stale-while-revalidate=86400",
        ...(robots.includes("noindex") ? { "x-robots-tag": robots } : {}),
      },
    });
  } catch (err) {
    // A temporary database failure is not proof a page moved. Never 301 to a hub here:
    // Google caches that and can replace a valid canonical with the hub.
    const message = err instanceof Error ? err.message : String(err);
    const dataFailure = message.match(/Neon metadata query failed on ([a-z_]+) \((\d+)\)/i);
    const errorCode = dataFailure
      ? `NEON_DATA_${dataFailure[1].toUpperCase()}_HTTP_${dataFailure[2]}`
      : /timeout|abort/i.test(message)
        ? "NEON_REQUEST_TIMEOUT"
        : /fetch failed|network/i.test(message)
          ? "NEON_NETWORK_FAILURE"
          : "OG_META_UNEXPECTED_ERROR";

    console.error("og-meta temporary failure:", message);
    return new Response(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Temporarily unavailable | ${SITE_NAME}</title></head><body><h1>Temporarily unavailable</h1><p>Please retry this page shortly.</p></body></html>`,
      {
        status: 503,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "retry-after": "300",
          "x-og-error-code": errorCode,
        },
      },
    );
  }
}
