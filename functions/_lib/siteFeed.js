// The feed of new pages (/feed.xml, Atom). It is listed in robots.txt as a sitemap and names Google's feed hub, so a notice to the hub makes Google read it again.
export const SITE = "https://www.ompathstudy.com";
export const FEED = SITE + "/feed.xml";
export const HUB = "https://pubsubhubbub.appspot.com/";

const esc = (v) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plain = (v) => String(v ?? "").replace(/<[^>]+>/g, " ").replace(/[*_#`]+/g, "").replace(/\s+/g, " ").trim().slice(0, 300);
const when = (v) => { if (!v) return ""; const d = new Date(v); return Number.isNaN(d.getTime()) ? "" : d.toISOString(); };

/** Rows of { path, title, summary, at }, any order, to an Atom feed: newest first, one entry for an address, never a date that is not known. */
export function siteFeed(rows, limit = 150) {
  const seen = new Set();
  const list = rows.map((r) => ({ ...r, at: when(r.at) }))
    .filter((r) => r.at && r.title && /^\/[a-z]+\/[a-z0-9-]+$/i.test(r.path))
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .filter((r) => !seen.has(r.path) && seen.add(r.path))
    .slice(0, limit);
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<title>OmpathStudy: new notes, questions and health news</title>
<id>${SITE}/</id>
<link rel="alternate" type="text/html" href="${SITE}/"/>
<link rel="self" type="application/atom+xml" href="${FEED}"/>
<link rel="hub" href="${HUB}"/>
<updated>${list[0]?.at ?? "2026-01-01T00:00:00.000Z"}</updated>
<author><name>OmpathStudy</name></author>
${list.map((r) => `<entry><title>${esc(plain(r.title))}</title><id>${SITE}${r.path}</id><link rel="alternate" type="text/html" href="${SITE}${r.path}"/><updated>${r.at}</updated><summary>${esc(plain(r.summary || r.title))}</summary></entry>`).join("\n")}
</feed>`;
}
