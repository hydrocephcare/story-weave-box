// The news pages as search engines and link previews receive them: the whole article as real HTML with NewsArticle data.
import { NEWS_CATEGORY, SECTIONS, readNewsTags } from "../../api/_lib/newsHtml.js";

export { NEWS_CATEGORY };
export const ORIGIN = "https://www.ompathstudy.com";
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const name = (slug) => { const t = slug.replace(/-/g, " "); return t[0].toUpperCase() + t.slice(1); };
const publisher = { "@type": "Organization", name: "OmpathStudy", url: ORIGIN, logo: { "@type": "ImageObject", url: `${ORIGIN}/icon-512.png` } };

export function newsPage(row, related = []) {
  const info = readNewsTags(row.tags) || { section: "world", key: [], sources: [], pictures: [], topics: [] };
  const canonical = `${ORIGIN}/news/${row.slug}`;
  const text = String(row.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const figure = (p) => `<figure><img src="${esc(p.url)}" alt="${esc(p.caption)}"><figcaption>${esc(p.caption)} Picture: ${esc(p.credit)}</figcaption></figure>`;
  const body = `<main><nav><a href="/">OmpathStudy</a> / <a href="/news">Health news</a> / <a href="/news?section=${info.section}">${SECTIONS[info.section]}</a></nav><article><h1>${esc(row.title)}</h1><p>${esc(row.meta_description)}</p><p>OmpathStudy health desk, <time datetime="${esc(new Date(row.created_at).toISOString())}">${esc(new Date(row.created_at).toISOString().slice(0, 10))}</time></p>${info.pictures.slice(0, 1).map(figure).join("")}`
    + `<h2>Key points</h2><ul>${info.key.map((k) => `<li>${esc(k)}</li>`).join("")}</ul>${row.content}${info.pictures.slice(1).map(figure).join("")}`
    + (info.topics.length ? `<h2>Study this on OmpathStudy</h2><ul>${info.topics.map((t) => `<li><a href="${ORIGIN}/topic/${esc(t)}">${esc(name(t))}</a></li>`).join("")}</ul>` : "")
    + (info.sources.length ? `<h2>Where the facts come from</h2><ul>${info.sources.map((s) => `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.name)}</a></li>`).join("")}</ul>` : "")
    + `</article>${related.length ? `<h2>Read next</h2><ul>${related.map((r) => `<li><a href="/news/${esc(r.slug)}">${esc(r.title)}</a></li>`).join("")}</ul>` : ""}</main>`;
  const guide = info.section === "training" || info.section === "health";
  const schema = [{
    "@context": "https://schema.org", "@type": guide ? "Article" : "NewsArticle", headline: String(row.title).slice(0, 110), description: row.meta_description, articleSection: SECTIONS[info.section], articleBody: text.slice(0, 12000), wordCount: text.split(" ").length,
    image: info.pictures.length ? info.pictures.map((p) => p.url) : row.cover_image_url ? [row.cover_image_url] : undefined,
    datePublished: new Date(row.created_at).toISOString(), dateModified: new Date(info.updated || row.created_at).toISOString(), inLanguage: "en", isAccessibleForFree: true,
    author: { "@type": "Organization", name: "OmpathStudy health desk", url: `${ORIGIN}/news` }, publisher, mainEntityOfPage: canonical, citation: info.sources.map((s) => s.url),
  }, {
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Health news", `${ORIGIN}/news`], [SECTIONS[info.section], `${ORIGIN}/news?section=${info.section}`], [row.title, canonical]].map(([n, item], i) => ({ "@type": "ListItem", position: i + 1, name: n, item })),
  }];
  const asked = faq(row.content);
  if (asked.length) schema.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: asked.map((q) => ({ "@type": "Question", name: q.q, acceptedAnswer: { "@type": "Answer", text: q.a } })) });
  return { title: row.meta_title || row.title, description: String(row.meta_description || text).slice(0, 220), canonical, body, image: info.pictures[0]?.url || row.cover_image_url || undefined, schema };
}

/** The questions under "Common questions", each a bold question followed by its answer. */
export function faq(content) {
  const part = /<h2[^>]*>Common questions<\/h2>([\s\S]*?)(?=<h2|$)/.exec(String(content || ""))?.[1] || "";
  return [...part.matchAll(/<p><strong>([^<]+\?)<\/strong>\s*([\s\S]*?)<\/p>/g)].map((m) => ({ q: m[1].trim(), a: m[2].replace(/<[^>]+>/g, "").trim() })).filter((x) => x.a);
}

export function newsListPage(rows, section) {
  const named = SECTIONS[section] ? section : "";
  const list = rows.map((r) => ({ r, info: readNewsTags(r.tags) })).filter((x) => x.info && (!named || x.info.section === named));
  const heading = named === "training" ? "Medical training in Kenya" : named === "health" ? "Health guides for Kenya" : named ? `Health news: ${SECTIONS[named]}` : "Health news for Kenya and the world";
  const description = named === "health" ? "Common conditions explained in plain language: causes, signs, when to seek care, treatment and prevention." : named === "training" ? "Medical schools, entry requirements, internship, licensing and careers in Kenya." : "Outbreaks, health policy and medical training in Kenya, Africa and the world, explained in plain language for students and the public.";
  const canonical = `${ORIGIN}/news${named ? `?section=${named}` : ""}`;
  const body = `<main><h1>${heading}</h1><p>${description}</p><nav>${Object.entries(SECTIONS).map(([k, v]) => `<a href="/news?section=${k}">${v}</a>`).join(" ")} <a href="/stories">Student stories</a></nav>${list.slice(0, 60).map(({ r }) => `<article><h2><a href="/news/${esc(r.slug)}">${esc(r.title)}</a></h2><p>${esc(r.meta_description)}</p></article>`).join("")}`;
  return { title: `${heading} | OmpathStudy`, description, canonical, body, schema: { "@context": "https://schema.org", "@type": "CollectionPage", name: heading, url: canonical, description, publisher } };
}

/** Google News asks for a sitemap of the last two days only. */
export function newsSitemap(rows, now = Date.now()) {
  const recent = rows.filter((r) => { const t = Date.parse(r.created_at); return now - t < 2 * 86_400_000 && readNewsTags(r.tags) && !["training", "health"].includes(readNewsTags(r.tags).section); });
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${recent.map((r) => `<url><loc>${ORIGIN}/news/${esc(r.slug)}</loc><news:news><news:publication><news:name>OmpathStudy</news:name><news:language>en</news:language></news:publication><news:publication_date>${new Date(r.created_at).toISOString()}</news:publication_date><news:title>${esc(r.title)}</news:title></news:news></url>`).join("")}</urlset>`;
}
