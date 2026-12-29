import { supabase } from "@/integrations/supabase/client";

export const SITE_URL = "https://listings.kenyaadverts.co.ke";
export const SITE_NAME = "Escorts Hot";
export const TITLE_SUFFIX = " | Escorts Hot";
export const MAX_TITLE = 60;
export const MIN_LIVE_LISTINGS = 3;

export const TITLE_POOLS: Record<string, string[]> = {
  town: [
    "{place} Escorts & Call Girls – Verified Profiles",
    "{place} Escorts – Call Girls, Massage & GFE",
    "Escorts in {place} – Browse Call Girls Near You",
    "{place} Call Girls & Escorts – Photos, Direct Contact",
    "{place} Escorts: Independent Call Girls in {county}",
    "Verified {place} Escorts & Call Girls Directory",
    "{place} Escorts and Call Girls – Book Direct",
    "Call Girls in {place} – Escort Profiles & Rates",
    "{place} Escorts – Outcall & Incall Companions",
    "Browse {place} Escorts & Call Girls by Area",
  ],
  suburb: [
    "Escorts in {suburb} – {city} Call Girls",
    "{suburb} Escorts & Call Girls – {city}",
    "{suburb} Escorts – Verified {city} Profiles",
    "Call Girls in {suburb}, {city} – Photos & Contact",
    "{suburb} Escorts & Massage – {city}",
  ],
  service: [
    "{service} in {place} – Escort Profiles",
    "{service} Escorts in {place}",
    "{service} – {place} Escorts & Call Girls",
    "{service} in {place} – Book Direct",
  ],
  listing: [
    "{name} – {services} in {place}",
    "{name}, {age} – {place} Escort",
    "{name} – {place} Call Girl, {services}",
    "{name} in {place} – {services}",
    "{name} – {place} Escort Profile & Rates",
  ],
};

export const DESC_POOLS: Record<string, string[]> = {
  town: [
    "Browse {place} escorts and call girls with photos, services, rates and direct contact. Independent profiles across {county}.",
    "{place} escorts, call girls and massage companions in {county}. Compare profiles, areas and rates in one place.",
    "Looking for escorts in {place}? Verified call girls with real photos, listed services and phone numbers, updated daily.",
    "Independent {place} escorts and call girls in {county}. Browse by area, service and rate, then contact direct.",
    "{place} adult companionship in {county}: verified profiles, incall and outcall, massage and GFE listings.",
    "Every {place} escort and call girl on one page. Photos, services, rates and contact details, refreshed daily.",
  ],
  suburb: [
    "Escorts and call girls in {suburb}, {city}. Browse verified profiles with photos, services and direct contact.",
    "Looking for escorts in {suburb}? Verified {city} call girls with real photos, listed services and phone numbers.",
    "{suburb} escorts, massage and outcall companions in {city}. Compare profiles and rates, then contact direct.",
    "Independent escorts in {suburb}, {city}. Photos, services and rates, updated daily.",
  ],
  service: [
    "Find {service} escorts in {place}. Browse verified profiles offering {service}, with photos and direct contact.",
    "{service} in {place}: independent escorts and call girls, listed services, rates and phone numbers.",
    "Looking for {service} in {place}? Verified companions, real photos and direct contact details.",
  ],
  listing: [
    "{name} is a {age}-year-old escort in {place} offering {services}. Photos, rates and direct contact.",
    "Meet {name}, an independent {place} escort offering {services}. Real photos, listed rates and phone contact.",
    "{name} in {place}: {services}. Browse photos, rates and contact details on Escorts Hot.",
    "{place} escort {name} offers {services}. View the full profile, photos and rates.",
  ],
};

export function slugify(value: string): string {
  return (value || "")
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function hash(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 3);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > max * 0.6 ? space : cut.length).replace(/[\s,&–—:;|-]+$/, "")}…`;
}

export function truncateDescription(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const head = clean.slice(0, max);
  const stop = Math.max(head.lastIndexOf(". "), head.lastIndexOf("? "), head.lastIndexOf("! "));
  if (stop >= 90) return head.slice(0, stop + 1);
  return `${head.replace(/\s+\S*$/, "").replace(/[\s,&–—:;|-]+$/, "")}…`;
}

export type TitleVars = {
  place?: string;
  county?: string;
  suburb?: string;
  city?: string;
  service?: string;
  name?: string;
  services?: string[];
  age?: number | string | null;
};

function fill(pattern: string, vars: TitleVars): string {
  const services = Array.isArray(vars.services) ? vars.services.slice(0, 2).join(", ") : "";
  return pattern
    .replace(/\{place\}/g, vars.place || "")
    .replace(/\{county\}/g, vars.county || "")
    .replace(/\{suburb\}/g, vars.suburb || "")
    .replace(/\{city\}/g, vars.city || "")
    .replace(/\{service\}/g, vars.service || "")
    .replace(/\{name\}/g, vars.name || "")
    .replace(/\{services\}/g, services)
    .replace(/\{age\}/g, vars.age ? String(vars.age) : "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,–])/g, "$1")
    .trim();
}

function poolFor(kind: string, vars: TitleVars, index: number): string[] {
  const pool = TITLE_POOLS[kind] || TITLE_POOLS.town;
  // "Nairobi Escorts in Nairobi" — skip county patterns when the place is the county
  if (kind === "town" && vars.county && vars.county.toLowerCase() === (vars.place || "").toLowerCase()) {
    const filtered = pool.filter((p) => !p.includes("{county}"));
    return filtered.length ? filtered : pool;
  }
  return pool;
}

export function buildTitle(kind: string, vars: TitleVars, patternIndex?: number | null): string {
  const pool = poolFor(kind, vars, 0);
  const index = typeof patternIndex === "number" ? patternIndex % pool.length : hash(vars.place || vars.suburb || vars.name || kind) % pool.length;
  const title = fill(pool[index], vars);
  return truncate(title, MAX_TITLE);
}

export function buildDescription(kind: string, vars: TitleVars, patternIndex?: number | null): string {
  const pool = DESC_POOLS[kind] || DESC_POOLS.town;
  const index = typeof patternIndex === "number" ? patternIndex % pool.length : hash(vars.place || vars.suburb || vars.name || kind) % pool.length;
  const text = fill(pool[index], vars);
  if (text.length >= 90) return truncateDescription(text);
  const fallback = fill(DESC_POOLS.town[0], vars);
  return truncateDescription(fallback.length > text.length ? fallback : text);
}

/** Assign a stable pattern to every page in an already-ordered batch. Neighbours never collide. */
export function assignPatterns(pages: { slug: string }[], kind: string): number[] {
  const pool = TITLE_POOLS[kind] || TITLE_POOLS.town;
  const used = pages.map((p, i) => (hash(p.slug) + i) % pool.length);
  for (let i = 1; i < used.length; i++) {
    if (used[i] === used[i - 1]) used[i] = (used[i] + 1) % pool.length;
  }
  return used;
}

export function withSuffix(title: string, suffix = true): string {
  if (!suffix) return title;
  const room = MAX_TITLE - TITLE_SUFFIX.length;
  return `${truncate(title, room)}${TITLE_SUFFIX}`;
}

export function canonical(path: string): string {
  const clean = path.split("?")[0].replace(/\/+$/, "") || "/";
  return `${SITE_URL}${clean}`;
}

export function keywords(...parts: (string | null | undefined)[]): string {
  return Array.from(new Set(parts.filter(Boolean).map((p) => String(p).toLowerCase().trim()))).slice(0, 20).join(", ");
}

export const HUBS = ["/", "/browse", "/locations", "/services", "/blog"];

// Additional helpers retained by the current directory implementation.
export function buildListingDescription(vars: TitleVars): string {
  const services = (vars.services || []).slice(0, 2).join(", ");
  const age = vars.age ? `${vars.age}-year-old ` : "";
  const core = `${vars.name} is ${age}escort in ${vars.place}${services ? ` offering ${services}` : ""}. Photos, rates and direct contact.`;
  return truncateDescription(core);
}

export function buildServiceDescription(vars: TitleVars): string {
  return truncateDescription(
    `Find ${vars.service} escorts in Kenya. Browse verified profiles offering ${vars.service}, with photos, listed rates and direct contact.`,
  );
}

export function cleanPublicSlug(rawSlug: string | null | undefined, fallback = "profile"): string {
  return String(rawSlug || "")
    .toLowerCase()
    .trim()
    .replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, "")
    .replace(/-[0-9a-f]{6,12}$/i, "")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || fallback;
}

// Compatibility utilities retained for the study-content modules that still share this
// repository. They do not alter the directory's page metadata or title templates.
export function stripRichText(input: string, maxLength?: number): string {
  const normalized = String(input || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/!\[[^\]]*\]\((.*?)\)/g, " ")
    .replace(/\[([^\]]+)\]\((.*?)\)/g, "$1")
    .replace(/^#+\s+/gm, "")
    .replace(/[*_\x60>|]/g, " ")
    .replace(/#\w+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return typeof maxLength === "number" && maxLength > 0 ? normalized.slice(0, maxLength) : normalized;
}

export function examSummary(content: string | undefined | null): string {
  const source = content || "";
  const count = (source.match(/^\s*(?:[-*]\s*)?\(?A[.)]\s/gm) || []).length;
  if (count < 5) return "";
  const hasAnswers = (source.match(/^\W*(?:\*\*)?\s*(?:correct )?answer\b/gim) || []).length >= count / 2;
  return count + " multiple-choice questions" + (hasAnswers ? " with answers" : "") + " for exam practice.";
}

export function readableSummary(description: string | undefined | null, content: string | undefined | null, maxLength = 140): string {
  const messy = (t: string) => /#{2,}|\s[-–—]\s[-–—]\s|^\d+[.)]\s|\*\*|\|/.test(t);
  const d = stripRichText(description || "");
  if (d.length >= 40 && !messy(description || "")) return d.slice(0, maxLength);
  const exam = examSummary(content);
  if (exam) return exam;
  const lines = (content || "").replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim().replace(/^([-*•]|\d+[.)])\s+/, "");
    if (!t || /^(#|!\[|\||-{3,}|>|\x60{3})/.test(t)) continue;
    let plain = stripRichText(t);
    if (plain.length < 50 || !/[.!?]$/.test(plain)) continue;
    if (/^(school of|department of|university of|section [a-d]\b|instructions|answer all|time:|date:|note:|explanation|rationale|remember|clinical significance|answer|correct answer|question|q\d+|\d+[.)]|attempt all)/i.test(plain)) continue;
    if (/\?$/.test(plain) || /source pages?|transcription|original paper|scanned|scan\b/i.test(plain)) continue;
    if (plain === plain.toUpperCase()) continue;
    if (plain.length < 90) {
      const nxt = stripRichText((lines[i + 1] || "").trim().replace(/^([-*•]|\d+[.)])\s+/, ""));
      if (nxt && /^[A-Z]/.test(nxt) && !/^#/.test((lines[i + 1] || "").trim())) plain = plain + " " + nxt;
    }
    return plain.slice(0, maxLength);
  }
  return d && !messy(description || "") ? d.slice(0, maxLength) : examSummary(content);
}
export function buildStaticNoteMeta(note: {
  title: string;
  year: number;
  unit: string;
  description?: string | null;
}): { title: string; description: string } {
  const unit = /obstetrics\s*&\s*gynaecology/i.test(note.unit) ? "O&G" : note.unit;
  const candidates = [
    note.title + " | Year " + note.year + " " + unit + " Notes",
    note.title + " | Year " + note.year + " Notes",
    note.title,
  ];
  let title = candidates.find((candidate) => candidate.length <= 60) || note.title;
  if (title.length > 60) {
    const shortened = title.slice(0, 59);
    const boundary = shortened.lastIndexOf(" ");
    title = shortened.slice(0, boundary > 40 ? boundary : 59).trimEnd() + "…";
  }
  const plain = stripRichText(note.description || "");
  let description = plain;
  if (plain.length > 160) {
    const cut = plain.slice(0, 159);
    const boundary = cut.lastIndexOf(" ");
    description = cut.slice(0, boundary > 120 ? boundary : 159).replace(/[,:;—-]+$/, "").trimEnd() + "…";
  }
  return { title, description };
}

export function extractFirstImageFromContent(content: string): string | null {
  if (!content) return null;
  const markdown = content.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/i)?.[1];
  if (markdown) return markdown;
  const html = content.match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i)?.[1];
  return html && !html.startsWith("data:image/") ? html : null;
}

export function slugifyText(value: string): string {
  return String(value || "").toLowerCase().trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function buildStoryPath(story: { id: string; title: string; slug?: string | null }): string {
  if (story.slug) return "/stories/" + story.slug;
  return "/stories/" + story.id + "-" + (slugifyText(story.title) || "story");
}

export function storySlugBase(title: string): string {
  const slug = slugifyText(title);
  return (slug.length <= 70 ? slug : slug.slice(0, 70).replace(/-[^-]*$/, "") || slug.slice(0, 70)) || "story";
}

export function extractStoryIdFromParam(value?: string): string | null {
  if (!value) return null;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (uuid.test(value)) return value;
  return value.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:-|$)/i)?.[1] || null;
}

const BASE_KEYWORDS = [
  "medical school notes", "free MCQs with answers", "past papers", "flashcards", "MBBS", "MBChB", "medical students worldwide",
];

export function buildKeywords(topic: string, extra: string[] = []): string {
  const terms = new Set<string>();
  if (topic) terms.add(topic.toLowerCase());
  [...BASE_KEYWORDS, ...extra].forEach((term) => { if (term) terms.add(term); });
  return Array.from(terms).slice(0, 25).join(", ");
}

export const shareCard = (title: string, kind = "Ompath Study") =>
  SITE_URL + "/api/note-card?title=" + encodeURIComponent(title.split(/ [|–] /)[0].slice(0, 110)) + "&kind=" + encodeURIComponent(kind);

/** Submit newly published URLs for Google indexing. Failures remain non-blocking. */
export function autoIndexUrls(urls: string[]) {
  if (!urls.length) return;
  supabase.functions.invoke("google-indexing", {
    body: { action: "auto_index", urls },
  }).catch(() => { /* silent */ });
}

type DynamicMetaConfig = {
  title: string;
  description?: string;
  image?: string;
  url?: string;
  type?: "website" | "article";
  keywords?: string[];
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
};

export function updateMetaTags({
  title,
  description,
  image,
  url,
  type = "website",
  keywords: metaKeywords,
  jsonLd,
}: DynamicMetaConfig): void {
  if (typeof document === "undefined") return;
  document.title = title;
  const picture = image && !/og-default/.test(image) ? image : shareCard(title);
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const canonicalUrl = url || SITE_URL + path;
  const keywordContent = metaKeywords && metaKeywords.length ? metaKeywords.join(", ") : buildKeywords(title);
  const tags = [
    { name: "description", content: description },
    { name: "keywords", content: keywordContent },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:image", content: picture },
    { property: "og:url", content: canonicalUrl },
    { property: "og:type", content: type },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: picture },
  ];
  for (const tag of tags) {
    if (!tag.content) continue;
    const selector = tag.name ? 'meta[name="' + tag.name + '"]' : 'meta[property="' + tag.property + '"]';
    let element = document.querySelector(selector);
    if (!element) {
      element = document.createElement("meta");
      if (tag.name) element.setAttribute("name", tag.name);
      if (tag.property) element.setAttribute("property", tag.property);
      document.head.appendChild(element);
    }
    element.setAttribute("content", tag.content);
  }
  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.setAttribute("rel", "canonical");
    document.head.appendChild(canonical);
  }
  canonical.setAttribute("href", canonicalUrl);
  document.querySelectorAll('script[data-managed-ld="1"]').forEach((node) => node.remove());
  if (jsonLd) {
    const blocks = Array.isArray(jsonLd) ? jsonLd : [jsonLd];
    for (const block of blocks) {
      const script = document.createElement("script");
      script.setAttribute("type", "application/ld+json");
      script.setAttribute("data-managed-ld", "1");
      script.textContent = JSON.stringify(block);
      document.head.appendChild(script);
    }
  }
}

