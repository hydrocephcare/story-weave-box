// The news pages as search engines and link previews receive them: the whole article as real HTML with NewsArticle data.
import { KISWAHILI_CATEGORY, KISWAHILI_GROUPS, NEWS_CATEGORY, QUESTIONS_CATEGORY, QUESTION_GROUPS, SECTIONS, readNewsTags } from "../../api/_lib/newsHtml.js";
import { HEALTH_PATHS } from "../../src/health/serverText.js";
import { newsHead } from "../../src/lib/newsHead.js";
import { REGIONS, placeNamed, placesIn, regionsIn } from "../../src/lib/world.js";

export { KISWAHILI_CATEGORY, NEWS_CATEGORY, QUESTIONS_CATEGORY };
export const ORIGIN = "https://www.ompathstudy.com";
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const name = (slug) => { const t = slug.replace(/-/g, " "); return t[0].toUpperCase() + t.slice(1); };
const publisher = { "@type": "Organization", name: "OmpathStudy", url: ORIGIN, logo: { "@type": "ImageObject", url: `${ORIGIN}/icon-512.png` } };

export function newsPage(row, related = []) {
  const info = readNewsTags(row.tags) || { section: "world", key: [], sources: [], pictures: [], topics: [] };
  const question = info.section === "question", swahili = row.category === KISWAHILI_CATEGORY, groups = swahili ? KISWAHILI_GROUPS : QUESTION_GROUPS, home = swahili ? "/maswali" : question ? "/questions" : "/news", homeName = swahili ? "Maswali ya afya" : question ? "Health questions" : "Health news", t = (en, sw) => (swahili ? sw : en);
  const part = question ? groups[info.group] || homeName : SECTIONS[info.section], partPath = question ? `${home}?about=${info.group}` : `${home}?section=${info.section}`;
  const canonical = `${ORIGIN}${home}/${row.slug}`;
  const text = String(row.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const figure = (p) => `<figure><img src="${esc(p.url)}" alt="${esc(p.caption)}"><figcaption>${esc(p.caption)} Picture: ${esc(p.credit)}</figcaption></figure>`;
  const body = `<main><nav><a href="/">OmpathStudy</a> / <a href="${home}">${homeName}</a> / <a href="${partPath}">${part}</a></nav><article><h1>${esc(row.title)}</h1><p>${esc(row.meta_description)}</p><p>OmpathStudy health desk, <time datetime="${esc(new Date(row.created_at).toISOString())}">${esc(new Date(row.created_at).toISOString().slice(0, 10))}</time></p>${info.pictures.slice(0, 1).map(figure).join("")}`
    + `<h2>${t("Key points", "Kwa ufupi")}</h2><ul>${info.key.map((k) => `<li>${esc(k)}</li>`).join("")}</ul>${row.content}${info.pictures.slice(1).map(figure).join("")}`
    + (info.topics.length ? `<h2>${t("Study this on OmpathStudy", "Jifunze zaidi")}</h2><ul>${info.topics.map((t) => `<li><a href="${ORIGIN}/topic/${esc(t)}">${esc(name(t))}</a></li>`).join("")}</ul>` : "")
    + (info.sources.length ? `${swahili && info.of ? `<p><a hreflang="en" href="${ORIGIN}/questions/${esc(info.of)}">Read in English</a></p>` : ""}<h2>${t("Where the facts come from", "Ukweli unatoka wapi")}</h2><ul>${info.sources.map((s) => `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.name)}</a></li>`).join("")}</ul>` : "")
    + `</article>${related.length ? `<h2>${t("Read next", "Soma pia")}</h2><ul>${related.map((r) => `<li><a href="${home}/${esc(r.slug)}">${esc(r.title)}</a></li>`).join("")}</ul>` : ""}</main>`;
  const guide = question || info.section === "training" || info.section === "health";
  const schema = [{
    "@context": "https://schema.org", "@type": guide ? "Article" : "NewsArticle", headline: String(row.title).slice(0, 110), description: row.meta_description, articleSection: part, articleBody: text.slice(0, 12000), wordCount: text.split(" ").length,
    image: info.pictures.length ? info.pictures.map((p) => p.url) : row.cover_image_url ? [row.cover_image_url] : undefined,
    datePublished: new Date(row.created_at).toISOString(), dateModified: new Date(info.updated || row.created_at).toISOString(), inLanguage: swahili ? "sw" : "en", isAccessibleForFree: true,
    author: { "@type": "Organization", name: "OmpathStudy health desk", url: `${ORIGIN}${home}` }, publisher, mainEntityOfPage: canonical, citation: info.sources.map((s) => s.url),
  }, {
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [[homeName, `${ORIGIN}${home}`], [part, `${ORIGIN}${partPath}`], [row.title, canonical]].map(([n, item], i) => ({ "@type": "ListItem", position: i + 1, name: n, item })),
  }];
  const asked = [...(question ? [{ q: row.title, a: firstAnswer(row.content) || row.meta_description }] : []), ...faq(row.content)];
  if (asked.length) schema.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: asked.map((q) => ({ "@type": "Question", name: q.q, acceptedAnswer: { "@type": "Answer", text: q.a } })) });
  return { title: row.meta_title || row.title, description: String(row.meta_description || text).slice(0, 220), canonical, body, image: info.pictures[0]?.url || row.cover_image_url || undefined, schema };
}

/** The paragraph that opens an answer: it answers the question by itself. */
export const firstAnswer = (content) => (/^\s*<p>([\s\S]*?)<\/p>/.exec(String(content || ""))?.[1] || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

/** The questions under "Common questions", each a bold question followed by its answer. */
export function faq(content) {
  const part = /<h2[^>]*>(?:Common questions|Maswali ya kawaida)<\/h2>([\s\S]*?)(?=<h2|$)/.exec(String(content || ""))?.[1] || "";
  return [...part.matchAll(/<p><strong>([^<]+\?)<\/strong>\s*([\s\S]*?)<\/p>/g)].map((m) => ({ q: m[1].trim(), a: m[2].replace(/<[^>]+>/g, "").trim() })).filter((x) => x.a);
}

const EVENTS = ["kenya", "africa", "world"];
/** The countries and regions a report is about, by its section and the words of its title. Guides are for readers everywhere. */
export function placesOf(row, info = readNewsTags(row.tags)) {
  if (!info || !EVENTS.includes(info.section)) return { countries: [], regions: [] };
  const countries = [...new Set([...(info.section === "kenya" ? ["Kenya"] : []), ...placesIn(row.title).map((p) => p.name)])];
  return { countries, regions: [...new Set([...regionsIn(row.title), ...(info.section === "world" ? [] : ["africa"])])] };
}
/** The news of a section, a country or a region. A country without a story is not for search engines. */
export function newsListPage(rows, section, where = "") {
  const old = { kenya: "Kenya", africa: "africa" }[section], named = section === "health" || section === "training" ? section : "", region = !named && Object.hasOwn(REGIONS, where || old || "") ? where || old : "", country = !named && !region ? placeNamed(where || old || "")?.name ?? "" : "";
  const list = rows.map((r) => ({ r, info: readNewsTags(r.tags) })).filter((x) => x.info).map((x) => ({ ...x, at: placesOf(x.r, x.info) })), mine = list.filter((x) => (named ? x.info.section === named : region ? x.at.regions.includes(region) : country ? x.at.countries.includes(country) : true));
  const head = newsHead(named, region || country), canonical = `${ORIGIN}${head.path}`;
  const known = [...new Set(list.flatMap((x) => x.at.countries))].sort();
  const nav = `<nav><a href="/news">Top stories</a> ${Object.entries(REGIONS).map(([k, v]) => `<a href="/news?region=${k}">${v}</a>`).join(" ")} <a href="/news?section=health">Health guides</a> <a href="/news?section=training">Medical schools and careers</a> <a href="/outbreaks">Outbreaks now</a></nav>`;
  const body = `<main><h1>${esc(head.heading)}</h1><p>${esc(head.lead)}</p>${nav}${mine.slice(0, 60).map(({ r }) => `<article><h2><a href="/news/${esc(r.slug)}">${esc(r.title)}</a></h2><p>${esc(r.meta_description)}</p></article>`).join("")}<h2>Health news by country</h2><ul>${known.map((c) => `<li><a href="/news?place=${encodeURIComponent(c)}">${esc(c)}</a></li>`).join("")}</ul>`;
  return { title: head.title, description: head.description, canonical, body, empty: !mine.length, schema: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: head.heading, url: canonical, description: head.description, publisher, mainEntity: { "@type": "ItemList", itemListElement: mine.slice(0, 60).map(({ r }, i) => ({ "@type": "ListItem", position: i + 1, url: `${ORIGIN}/news/${r.slug}`, name: r.title })) } }] };
}
/** The addresses of the news lists that have a story: the sections, the regions and the countries. */
export function newsLists(rows) {
  const all = rows.map((r) => placesOf(r)), countries = [...new Set(all.flatMap((x) => x.countries))].sort(), regions = [...new Set(all.flatMap((x) => x.regions))];
  return ["/news", "/news?section=health", "/news?section=training", ...regions.map((r) => `/news?region=${r}`), ...countries.map((c) => `/news?place=${encodeURIComponent(c)}`)];
}

const QUESTIONS_ABOUT = "Clear answers to the health questions people ask most: symptoms, causes, treatment, normal values and when to see a doctor, with the sources of each answer.";
const MASWALI_ABOUT = "Majibu ya wazi kwa Kiswahili kuhusu dalili, sababu, matibabu, dawa, vipimo na wakati wa kumwona daktari, pamoja na vyanzo vyake.";
export function questionsListPage(rows, group = "", swahili = false) {
  const GROUPS = swahili ? KISWAHILI_GROUPS : QUESTION_GROUPS, home = swahili ? "/maswali" : "/questions", about = swahili ? MASWALI_ABOUT : QUESTIONS_ABOUT;
  const named = Object.hasOwn(GROUPS, group) ? group : "";
  const list = rows.map((r) => ({ r, info: readNewsTags(r.tags) })).filter((x) => x.info && (!named || x.info.group === named));
  const heading = named === "medics" ? "Clinical questions for medical students and clinicians" : named ? `${swahili ? "Maswali ya afya" : "Health questions"}: ${GROUPS[named]}` : swahili ? "Maswali ya afya na majibu yake" : "Common health questions answered";
  const canonical = `${ORIGIN}${home}${named ? `?about=${named}` : ""}`;
  const other = swahili ? '<a hreflang="en" href="/questions">Health questions in English</a>' : '<a hreflang="sw" href="/maswali">Maswali ya afya kwa Kiswahili</a> <a href="/news">Health news</a> <a href="/topics">Medical topics</a>';
  const body = `<main><h1>${heading}</h1><p>${about}</p><nav>${Object.entries(GROUPS).map(([k, v]) => `<a href="${home}?about=${k}">${v}</a>`).join(" ")} ${other}</nav>${list.map(({ r }) => `<article><h2><a href="${home}/${esc(r.slug)}">${esc(r.title)}</a></h2><p>${esc(r.meta_description)}</p></article>`).join("")}</main>`;
  return { title: `${heading} | OmpathStudy`, description: about, canonical, body, schema: { "@context": "https://schema.org", "@type": "CollectionPage", name: heading, url: canonical, description: about, inLanguage: swahili ? "sw" : "en", publisher, mainEntity: { "@type": "ItemList", itemListElement: list.slice(0, 100).map(({ r }, i) => ({ "@type": "ListItem", position: i + 1, url: `${ORIGIN}${home}/${r.slug}`, name: r.title })) } } };
}

/** Every answer in both languages, the pages of each kind, and the health tools. Each pair of languages points at the other. */
export function questionsSitemap(rows) {
  const when = (r) => { const t = new Date(readNewsTags(r.tags)?.updated || r.created_at); return Number.isNaN(t.getTime()) ? "" : t.toISOString(); };
  const mod = (list) => { const last = list.map(when).filter(Boolean).sort().at(-1); return last ? `<lastmod>${last}</lastmod>` : ""; };
  const sw = rows.filter((r) => r.category === KISWAHILI_CATEGORY), en = rows.filter((r) => r.category !== KISWAHILI_CATEGORY), twin = new Map(sw.map((r) => [readNewsTags(r.tags)?.of, r.slug]));
  const alt = (a, b) => `<xhtml:link rel="alternate" hreflang="en" href="${ORIGIN}/questions/${esc(a)}"/><xhtml:link rel="alternate" hreflang="sw" href="${ORIGIN}/maswali/${esc(b)}"/>`;
  const slugs = new Set(en.map((r) => r.slug));
  const one = (r, home, a, b) => `<url><loc>${ORIGIN}${home}/${esc(r.slug)}</loc>${mod([r])}${r.cover_image_url ? `<image:image><image:loc>${esc(r.cover_image_url)}</image:loc></image:image>` : ""}${a && b ? alt(a, b) : ""}</url>`;
  const lists = (list, home, groups) => `<url><loc>${ORIGIN}${home}</loc>${mod(list)}</url>${Object.keys(groups).map((g) => [g, list.filter((r) => readNewsTags(r.tags)?.group === g)]).filter(([, l]) => l.length > 2).map(([g, l]) => `<url><loc>${ORIGIN}${home}?about=${g}</loc>${mod(l)}</url>`).join("")}`;
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">${lists(en, "/questions", QUESTION_GROUPS)}${sw.length ? lists(sw, "/maswali", KISWAHILI_GROUPS) : ""}${HEALTH_PATHS.map((p) => `<url><loc>${ORIGIN}${p}</loc></url>`).join("")}${en.map((r) => one(r, "/questions", r.slug, twin.get(r.slug))).join("")}${sw.map((r) => { const of = readNewsTags(r.tags)?.of; return one(r, "/maswali", slugs.has(of) ? of : "", r.slug); }).join("")}</urlset>`;
}

/** Google News asks for a sitemap of the last two days only. */
export function newsSitemap(rows, now = Date.now()) {
  const recent = rows.filter((r) => { const t = Date.parse(r.created_at); return now - t < 2 * 86_400_000 && readNewsTags(r.tags) && !["training", "health"].includes(readNewsTags(r.tags).section); });
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${recent.map((r) => `<url><loc>${ORIGIN}/news/${esc(r.slug)}</loc><news:news><news:publication><news:name>OmpathStudy</news:name><news:language>en</news:language></news:publication><news:publication_date>${new Date(r.created_at).toISOString()}</news:publication_date><news:title>${esc(r.title)}</news:title></news:news></url>`).join("")}</urlset>`;
}
