// How a health report is written down. Reports and guides live in the same table as student stories; everything that makes one a report
// (section, key points, sources, event, topics, pictures) is kept in its tags, so no database change is needed.

export const NEWS_CATEGORY = "Health news";
/** Answers to common questions: laid out like the news, on their own page (/questions) and never in a list of news or stories. */
export const QUESTIONS_CATEGORY = "Health questions";
export const QUESTION_GROUPS = { signs: "Signs and symptoms", what: "Causes and meaning", treat: "Treatment and first aid", prevent: "Prevention", body: "Normal values", meds: "Medicines", tests: "Tests and results", medics: "For medics" };
/** The same answers in Kiswahili, at /maswali. */
export const KISWAHILI_CATEGORY = "Maswali ya afya";
export const KISWAHILI_GROUPS = { signs: "Dalili", what: "Sababu na maana", treat: "Matibabu na huduma ya kwanza", prevent: "Kinga", body: "Viwango vya kawaida", meds: "Dawa", tests: "Vipimo" };
/** The categories that are not stories written by students. */
export const DESK_CATEGORIES = [NEWS_CATEGORY, QUESTIONS_CATEGORY, KISWAHILI_CATEGORY];
export const SECTIONS = { kenya: "Kenya", africa: "Africa", world: "World", health: "Health guides", training: "Medical training" };

/** A section a report may carry. "question" is not shown among the sections of the news. */
export const isSection = (s) => s === "question" || Object.hasOwn(SECTIONS, s ?? "");

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = (text) => esc(text)
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
export const headingId = (text) => String(text).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/** The small set of marks a report uses: headings, lists, numbered lists, tables and paragraphs. */
export function toHtml(markdown) {
  const out = [];
  const lines = String(markdown || "").replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length;) {
    const line = lines[i].trim();
    const take = (re) => { const got = []; while (i < lines.length && re.test(lines[i].trim())) got.push(lines[i++].trim()); return got; };
    if (!line) { i++; continue; }
    const h = /^(#{2,3})\s+(.+)$/.exec(line);
    if (h) { const n = h[1].length; out.push(`<h${n} id="${headingId(h[2])}">${inline(h[2])}</h${n}>`); i++; continue; }
    if (line.startsWith("|")) {
      const rows = take(/^\|/).filter((r) => !/^\|[\s:|-]+\|$/.test(r)).map((r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
      const [head, ...body] = rows;
      out.push(`<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    if (/^[-*] /.test(line)) { out.push(`<ul>${take(/^[-*] /).map((l) => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>`); continue; }
    if (/^\d+\. /.test(line)) { out.push(`<ol>${take(/^\d+\. /).map((l) => `<li>${inline(l.replace(/^\d+\. /, ""))}</li>`).join("")}</ol>`); continue; }
    out.push(`<p>${inline(line)}</p>`); i++;
  }
  return out.join("\n");
}

/** Reads a report written as a text file: "name: value" lines, a blank line, then the article. */
export function readReport(file) {
  const text = String(file).replace(/\r/g, "");
  const cut = text.indexOf("\n\n");
  const report = { key: [], sources: [], pictures: [], topics: [], body: text.slice(cut + 2).trim() };
  for (const line of text.slice(0, cut).split("\n")) {
    const m = /^([a-z]+):\s*(.+)$/.exec(line); if (!m) continue;
    const [, name, value] = m;
    if (name === "key") report.key.push(value);
    else if (name === "source") { const [n, u] = value.split(" | "); report.sources.push({ name: n.trim(), url: u.trim() }); }
    else if (name === "picture") { const [url, caption, credit, page] = value.split(" | ").map((x) => x.trim()); report.pictures.push({ url, caption, credit, page }); }
    else if (name === "topics") report.topics = value.split(",").map((x) => x.trim()).filter(Boolean);
    else report[name] = value;
  }
  return report;
}

export const pack = (name, ...parts) => `${name}:${parts.map((p) => encodeURIComponent(String(p ?? ""))).join("|")}`;
export function newsTags(r) {
  return [
    "news", `section:${isSection(r.section) ? r.section : "world"}`,
    ...(QUESTION_GROUPS[r.group] ? [`ask:${r.group}`] : []), ...(r.about ? [`about:${r.about}`] : []),
    ...(r.event ? [`event:${r.event}`] : []),
    ...r.key.map((k) => pack("key", k)),
    ...r.sources.map((s) => pack("source", s.name, s.url)),
    ...(r.pictures || []).map((p) => pack("picture", p.url, p.caption, p.credit, p.page)),
    ...(r.topics || []).map((t) => `topic:${t}`),
    ...(r.auto ? ["auto"] : []),
  ];
}

const https = (u) => (/^https:\/\/[^\s"'<>]+$/i.test(u || "") ? u : "");
export function readNewsTags(tags) {
  const list = Array.isArray(tags) ? tags : [];
  if (!list.includes("news")) return null;
  const all = (name) => list.filter((t) => t.startsWith(name + ":")).map((t) => t.slice(name.length + 1).split("|").map((x) => { try { return decodeURIComponent(x); } catch { return x; } }));
  const section = all("section")[0]?.[0];
  return {
    section: isSection(section) ? section : "world",
    group: all("ask")[0]?.[0] || "",
    about: all("about")[0]?.[0] || "",
    event: all("event")[0]?.[0] || "",
    of: all("of")[0]?.[0] || "",
    updated: all("updated")[0]?.[0] || "",
    key: all("key").map(([k]) => k),
    sources: all("source").map(([name, url]) => ({ name, url: https(url) })).filter((s) => s.url),
    pictures: all("picture").map(([url, caption, credit, page]) => ({ url: https(url), caption: caption || "", credit: credit || "", page: https(page) })).filter((p) => p.url),
    topics: all("topic").map(([t]) => t),
    auto: list.includes("auto"),
  };
}

export const readingMinutes = (html) => Math.max(1, Math.round(String(html).replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length / 210));

/** The row that goes into the stories table. */
export function toStoryRow(r) {
  const content = toHtml(r.body);
  return {
    title: r.title, slug: r.slug, content, category: r.section === "question" ? QUESTIONS_CATEGORY : NEWS_CATEGORY, published: true,
    meta_title: r.title.length <= 60 ? r.title : null, meta_description: r.summary,
    cover_image_url: r.pictures?.[0]?.url || null, og_image_url: r.pictures?.[0]?.url || null,
    reading_time_minutes: readingMinutes(content), tags: newsTags(r),
  };
}
