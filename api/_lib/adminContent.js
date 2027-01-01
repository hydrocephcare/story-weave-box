// The admin tools that work on many posts at once: improve a note, pictures, search titles and descriptions, telling search engines, tidying.
// Everything is read and written with the administrator's own login, so the database rules apply. Rules kept everywhere:
// the address (slug) of a page is never changed, nothing is deleted for good, and the text before a change is kept in agent_log for Undo.
import { PostgrestClient } from "@supabase/postgrest-js";
import { DEFAULT_DATA_API, isNeonAdmin } from "./neonAdmin.js";
import { askJson } from "./llm.js";
import { findPictures } from "../../scripts/news/pictures.mjs";
import { diagnose, saveRules } from "./seoErrors.js";
import { MAIN, SITES, addressOf } from "../../src/lib/hosts.js";
import { readPicture } from "./pictureRef.js";
import { cleanContent, detectBestCategory, extractEssays, extractMcqs, inferTitleFromContent, isMcqContent, looksLikeEssayContent, normalizeTitle } from "./noteSorting.js";

const KEY = "6c6b3c3af0c96186d41fc96dc49ea13c"; // the public IndexNow key file at the root of every site
const NEWS = { "Health news": "/news/", "Health questions": "/questions/", "Maswali ya afya": "/maswali/" };
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const one = (value, most) => String(value ?? "").replace(/["“”]/g, "").replace(/\s+/g, " ").trim().slice(0, most);

export const dbFor = (token) => new PostgrestClient(String(process.env.NEON_DATA_API_URL || DEFAULT_DATA_API).replace(/\/+$/, ""), { headers: { Authorization: `Bearer ${token}` } });
const got = ({ data, error }, what) => { if (error) fail(`${what}: ${error.message}`, 502); return data; };

/** Ends at a word, never in the middle of one. */
export function clip(value, most) {
  const text = one(value, 1000);
  if (text.length <= most) return text;
  const cut = text.slice(0, most + 1), at = cut.lastIndexOf(" ");
  return cut.slice(0, at > most * 0.6 ? at : most).replace(/[\s,;:|–-]+$/, "");
}

export const firstPicture = (content) => /!\[[^\]]*\]\((https?:\/\/[^\s)]+)/.exec(content || "")?.[1] || /<img[^>]+src=["'](https?:\/\/[^"']+)/i.exec(content || "")?.[1] || "";
/** The made share picture of a page with no photo of its own: title, unit and year on the site's own card. */
export const cardFor = (row, kind = "Notes") => {
  const year = /^Year\s*(\d)/i.exec(row.category || "")?.[1], unit = String(row.category || "").replace(/^Year\s*\d+:\s*/i, "");
  return `${MAIN}/api/note-card?${new URLSearchParams({ title: String(row.title || "").slice(0, 110), kind, ...(year ? { year } : {}), ...(unit ? { unit } : {}) })}`;
};

const slugFor = (title) => `${one(title, 200).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}-${crypto.randomUUID().slice(0, 6)}`;

/** A note in pieces the writer can take, cut only where a section starts (or at an empty line in a very long section). */
export function sections(content, size = 9000) {
  const parts = String(content).split(/(?=^##\s)/m).flatMap((s) => (s.length <= size ? [s] : s.split(/(?<=\n)\n/)));
  const out = [];
  for (const p of parts) {
    if (out.length && out[out.length - 1].length + p.length <= size) out[out.length - 1] += (/^##\s/.test(p) ? "" : "\n") + p;
    else out.push(p);
  }
  return out.filter((p) => p.trim());
}

/** Whether a rewritten piece may replace the old one: nothing was dropped. */
export function keepsEverything(before, after) {
  const count = (t, re) => (t.match(re) || []).length;
  if (after.replace(/\s/g, "").length < before.replace(/\s/g, "").length * 0.85) return false;
  if (count(after, /^\s*\|/gm) < count(before, /^\s*\|/gm)) return false;
  for (const m of before.matchAll(/!?\[[^\]]*\]\((https?:\/\/[^\s)]+)/g)) if (!after.includes(m[1])) return false;
  const numbers = (t) => new Set(t.match(/\d+(?:\.\d+)?\s?(?:mg|mcg|g|ml|mmol|%|units|IU)\b/gi) || []);
  const now = numbers(after);
  return [...numbers(before)].every((n) => now.has(n));
}

const IMPROVE = {
  format: "Improve only the layout: clear ## and ### headings, short paragraphs, '- ' bullet lists where things are listed, **bold** for key terms.",
  expand: "Keep everything that is there and add what a good textbook adds to these same headings: mechanism, how it is recognised, how it is confirmed, how it is managed. Name drug classes; never add a dose, figure or reference that is not in the text.",
};

async function upgrade({ id, type }, db, token) {
  const row = got(await db.from("articles").select("id,title,category,content").eq("id", id).maybeSingle(), "Could not open the note") || fail("This note was not found.", 404);
  const pieces = sections(row.content || "");
  if (!pieces.length) fail("This note is empty.");
  const made = new Array(pieces.length);
  let next = 0, changed = 0, problem = "";
  const worker = async () => {
    while (next < pieces.length) {
      const i = next++, piece = pieces[i];
      made[i] = piece;
      const prompt = `You edit one part of a medical study note for students. ${IMPROVE[type] || IMPROVE.format}
Keep every fact, number, table row, picture and link exactly. Plain English, British spelling, no emojis. Do not add a title, an introduction or a closing remark.
Return ONLY JSON: {"content":"the edited markdown of this part"}`;
      const answer = await askJson([{ content: prompt }, { content: `NOTE: ${row.title} (${row.category || "medicine"})\nPART ${i + 1} OF ${pieces.length}:\n${piece}` }], { authToken: token, temperature: 0.2, maxTokens: 8000, timeoutMs: 60000 });
      if (answer.error) { problem = answer.error; continue; }
      let text = ""; try { text = String(JSON.parse(answer.text.replace(/^```(?:json)?|```$/gm, "").trim()).content || ""); } catch { continue; }
      if (text && keepsEverything(piece, text)) { made[i] = `${text.trim()}\n`; changed++; }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (!changed) fail(problem || "The AI's version lost some of the text, so it was not used. Nothing was changed.", 502);
  const improved = made.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { id: row.id, title: row.title, original_length: row.content.length, improved_length: improved.length, improved_content: improved, parts: pieces.length, parts_improved: changed };
}

/** Keeps the old values for Undo, then saves. */
async function save(db, table, row, changes, summary) {
  const keys = Object.keys(changes).filter((k) => changes[k] !== row[k]);
  if (!keys.length) return false;
  const old = Object.fromEntries(keys.map((k) => [k, row[k] ?? null]));
  await db.rpc("admin_agent_log", { p_capability: "admin_tools", p_summary: summary, p_detail: { table, ids: [row.id] }, p_undo: { type: "rows", items: [{ table, id: row.id, old }] } });
  got(await db.from(table).update({ ...Object.fromEntries(keys.map((k) => [k, changes[k]])), ...(table === "stories" ? {} : { updated_at: new Date().toISOString() }) }).eq("id", row.id), "Could not save");
  return true;
}

async function apply({ id, content, title }, db) {
  const row = got(await db.from("articles").select("id,title,content").eq("id", id).maybeSingle(), "Could not open the note") || fail("This note was not found.", 404);
  const text = typeof content === "string" ? content.trim() : row.content;
  if (text.length < Math.max(40, String(row.content || "").length * 0.6)) fail("The new text is much shorter than the page, so it was not saved. Nothing was changed.");
  if (/\]\(data:image\//.test(text) && !/\]\(data:image\//.test(row.content || "")) fail("A picture must be an address, not the picture itself. Nothing was changed.");
  await save(db, "articles", row, { content: text, title: one(title, 160) || row.title }, `Edited "${clip(row.title, 80)}".`);
  return { success: true };
}

const MEDICAL = /patient|disease|infect|anatom|histolog|micrograph|patholog|parasite|bacteri|virus|blood|lesion|x-ray|radiograph|\bCT\b|\bMRI\b|ultrasound|surg|clinical|symptom|syndrome|tissue|cell|organ|mosquito|vaccin|nurse|hospital|drug|tablet/i, NOISE = /\bband\b|concert|festival|album|metal|football|advert|accredited|booking|near me|best \w+ in/i;
/** The checked picture a note already owns (public/pictures, one file for one page), or a free one that is clearly medical. */
async function ownPicture(id) {
  const list = await fetch(`${MAIN}/pictures/article.json`, { signal: AbortSignal.timeout(9000) }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const ref = list[String(id).slice(0, 12)]?.[0];
  return ref ? readPicture(ref) : null;
}
export function pictureWords(title) {
  const subject = String(title).replace(/\b(?:notes?|mcqs?|summary|revision|complete|comprehensive|short|introduction to|overview|questions?|past paper|explained|part \d+|year \d+)\b/gi, " ").split(/[:|(–—]/)[0].replace(/[^\p{L}\d' -]/gu, " ").replace(/\s+/g, " ").trim();
  const telling = subject.split(" ").filter((w) => w.length > 4 && !/^(?:acute|chronic|common|general|clinical|management|medical|disorders?|diseases?|system|approach|patient|about)$/i.test(w));
  return [...new Set([subject, telling.slice(0, 2).join(" ")])].filter((w) => w.length > 3);
}

async function picture({ id }, db) {
  const row = got(await db.from("articles").select("id,title,category,content").eq("id", id).maybeSingle(), "Could not open the note") || fail("This note was not found.", 404);
  const has = new Set([...String(row.content || "").matchAll(/\]\((https?:\/\/[^\s)]+)/g)].map((m) => decodeURIComponent(m[1].split("?")[0]).split("/").pop()));
  const own = await ownPicture(row.id), named = own && !has.has(decodeURIComponent(own.url(500)).split("/").pop());
  if (named) return { image_data_url: own.url(960), caption: row.title, credit: own.page, image_markdown: `![${one(row.title, 140)}](${own.url(960).replace(/\(/g, "%28").replace(/\)/g, "%29")})` };
  const [found] = (await findPictures(pictureWords(row.title).map((w) => `${w} medicine`), new Set(), { wait: 400 })).filter((p) => MEDICAL.test(p.caption + p.page) && !NOISE.test(p.caption + p.page + p.credit));
  if (!found) fail("No clearly medical picture with a free licence was found, so the page was left as it is.", 404);
  return { image_data_url: found.url, caption: found.caption, credit: found.credit, image_markdown: `![${one(found.caption || row.title, 140)}](${found.url})\n\n*Picture: ${one(found.credit, 160)}*` };
}

const yearOf = (year) => (/^Year [1-6]$/.test(String(year || "")) ? String(year) : "");
const SEO_COLUMNS = "id,title,category,slug,meta_title,meta_description,og_image_url,published";
const seoRow = (a) => {
  const missing = ["meta_title", "meta_description", "slug", "og_image_url"].filter((k) => !String(a[k] || "").trim());
  return { ...a, slug: a.slug || "", meta_title: a.meta_title || "", meta_description: a.meta_description || "", og_image_url: a.og_image_url || "", url: `${MAIN}/blog/${a.slug || a.id}`, seo_status: missing.length ? "missing" : "complete", missing_count: missing.length };
};

async function seoList({ year, include_unpublished, batch_size, cursor }, db) {
  const size = Math.min(200, Math.max(1, Number(batch_size) || 150));
  let q = db.from("articles").select(SEO_COLUMNS).is("deleted_at", null).order("id").limit(size);
  if (!include_unpublished) q = q.eq("published", true);
  if (yearOf(year)) q = q.like("category", `${yearOf(year)}:%`);
  if (cursor) q = q.gt("id", cursor);
  const rows = got(await q, "Could not read the posts") || [];
  return { articles: rows.map(seoRow), next_cursor: rows.at(-1)?.id || null, done: rows.length < size };
}

const plain = (t) => String(t || "").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\]\([^)]*\)/g, " ").replace(/<[^>]+>|[#>*_`|[\]]/g, " ").replace(/\s+/g, " ").trim();

/** Search title and description for a few posts in ONE request. Only the empty or bad fields, unless the admin asked for all of them. */
async function writeSeo(rows, fields, all, db, token) {
  const bad = { meta_title: (v) => !v || v.length > 65, meta_description: (v) => !v || v.length < 70 || v.length > 165 };
  const wants = (a, k) => fields?.[k] !== false && (all || bad[k](String(a[k] || "").trim()));
  const ask = rows.filter((a) => wants(a, "meta_title") || wants(a, "meta_description"));
  const written = new Map();
  if (ask.length) {
    const answer = await askJson([{ content: `You write what Google shows for pages of a medical study website. For each page: "title" (35 to 60 characters, the subject first, no site name) and "description" (120 to 155 characters, plain English, says what the reader learns, no quotes, no clickbait). Use only what the text shows.
Return ONLY JSON: {"results":[{"id":"...","title":"...","description":"..."}]}` }, { content: JSON.stringify(ask.map((a) => ({ id: a.id, title: a.title, unit: a.category, text: plain(a.content).slice(0, 700) }))) }], { authToken: token, temperature: 0.3, maxTokens: 3500 });
    if (answer.error) fail(answer.error, answer.status || 502);
    try { for (const r of JSON.parse(answer.text.replace(/^```(?:json)?|```$/gm, "").trim()).results || []) written.set(String(r.id), r); } catch { fail("The writer gave an unreadable answer. Nothing was changed.", 502); }
  }
  const done = [];
  for (const a of rows) {
    const w = written.get(a.id), changes = {};
    if (w && wants(a, "meta_title") && one(w.title, 200).length >= 15) changes.meta_title = clip(w.title, 60);
    if (w && wants(a, "meta_description") && one(w.description, 400).length >= 70) changes.meta_description = clip(w.description, 158);
    if (fields?.og_image_url !== false && !String(a.og_image_url || "").trim()) changes.og_image_url = firstPicture(a.content) || cardFor(a); // a card with the title, unit and year when the note has no photo
    // a page that has an address keeps it for ever: changing it loses its place on Google
    if (!a.slug && fields?.slug !== false) changes.slug = `${one(a.title, 200).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}-${a.id.slice(0, 6)}`;
    try { const changed = Object.keys(changes).length ? await save(db, "articles", a, changes, `Search details of "${clip(a.title, 80)}".`) : false; done.push({ id: a.id, title: a.title, action: changed ? `updated ${Object.keys(changes).map((k) => ({ meta_title: "title for Google", meta_description: "description", og_image_url: "share picture", slug: "address" })[k]).join(", ")}` : "already good", changes }); }
    catch (error) { done.push({ id: a.id, title: a.title, action: `not saved: ${error.message}` }); }
  }
  return done;
}

async function seoBatch({ batch_size, cursor, year, include_all, include_unpublished, fields }, db, token) {
  const size = Math.min(12, Math.max(1, Number(batch_size) || 8));
  let q = db.from("articles").select(`${SEO_COLUMNS},content`).is("deleted_at", null).order("id").limit(size);
  if (!include_unpublished) q = q.eq("published", true);
  if (yearOf(year)) q = q.like("category", `${yearOf(year)}:%`);
  if (cursor) q = q.gt("id", cursor);
  if (!include_all) q = q.or(["meta_title", "meta_description", "og_image_url", "slug"].flatMap((c) => [`${c}.is.null`, `${c}.eq.""`]).join(","));
  const rows = got(await q, "Could not read the posts") || [];
  if (!rows.length) return { done: true, updated: 0, processed_articles: [], next_cursor: null };
  const processed = await writeSeo(rows, fields, Boolean(include_all), db, token);
  return { updated: processed.filter((p) => p.action.startsWith("updated")).length, processed_articles: processed.map(({ changes, ...p }) => p), next_cursor: rows.at(-1).id, done: rows.length < size };
}

async function seoOne({ id, fields }, db, token) {
  const row = got(await db.from("articles").select(`${SEO_COLUMNS},content`).eq("id", id).maybeSingle(), "Could not open the note") || fail("This note was not found.", 404);
  const [done] = await writeSeo([row], fields, true, db, token);
  if (done.action.startsWith("not saved")) fail(done.action, 502);
  return { success: true, seo: done.changes, url: `${MAIN}/blog/${row.slug || done.changes?.slug || row.id}` };
}

/** What could be better, found by measuring the notes. No AI is used for this. */
async function scan(db) {
  const rows = got(await db.from("articles").select("id,title,category,content,is_raw").eq("published", true).is("deleted_at", null).not("title", "ilike", "%mcq%").not("title", "ilike", "%past paper%").order("updated_at", { ascending: true }).limit(40), "Could not read the posts") || [];
  const suggestions = [];
  for (const a of rows) {
    const text = a.content || "", words = plain(text).split(" ").length, heads = (text.match(/^#{2,3}\s/gm) || []).length, bullets = (text.match(/^\s*[-*]\s/gm) || []).length, lines = text.split("\n").filter((l) => l.trim()).length;
    const say = (suggestion, type, priority) => suggestions.push({ id: a.id, title: a.title, suggestion, type, priority, auto_safe: type === "format" });
    if (words < 250) say(`Only ${words} words: add the missing explanation.`, "expand", "high");
    else if (heads < 2) say("No clear headings: readers and Google cannot see the parts.", "format", "high");
    else if (bullets > lines * 0.75) say("Almost all bullets: some parts read better as short paragraphs.", "format", "medium");
    if (suggestions.length >= 20) break;
  }
  return { suggestions };
}

export async function contentUpgrade(body, db, token) {
  switch (body.action) {
    case "scan": return scan(db);
    case "upgrade": return upgrade(body, db, token);
    case "apply": return apply(body, db);
    case "generate_image": return picture(body, db);
    case "list_articles_seo": return seoList(body, db);
    case "generate_seo": case "bulk_seo": return seoBatch(body, db, token);
    case "generate_seo_single": return seoOne(body, db, token);
    default: return fail("Unknown action.");
  }
}

// ── telling search engines ──────────────────────────────────────────────
const OURS = new Set([new URL(MAIN).hostname, ...Object.values(SITES).map((s) => s.host)]);
/** Only our own pages, each at the address that is live now. */
export function ourUrls(urls) {
  const out = new Set();
  for (const raw of Array.isArray(urls) ? urls : []) {
    try { const u = new URL(String(raw), MAIN); if (u.hostname === "ompathstudy.com") u.hostname = new URL(MAIN).hostname; if (!OURS.has(u.hostname) || u.pathname.startsWith("/admin")) continue; out.add(u.pathname === "/" ? u.origin + "/" : addressOf(u.pathname)); } catch { /* not an address */ }
  }
  return [...out];
}
export async function announce(urls, fetchImpl = fetch) {
  const hosts = new Map();
  for (const u of ourUrls(urls)) { const h = new URL(u).host; hosts.set(h, [...(hosts.get(h) || []), u]); }
  let submitted = 0, failed = 0;
  for (const [host, list] of hosts) {
    const r = await fetchImpl("https://api.indexnow.org/indexnow", { method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify({ host, key: KEY, keyLocation: `https://${host}/${KEY}.txt`, urlList: list.slice(0, 9000) }), signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (r?.ok) submitted += list.length; else failed += list.length;
  }
  return { success: failed === 0, method: "indexnow", submitted, failed, note: "Bing, Yandex and the other IndexNow search engines were told at once. Google does not take addresses this way: it reads the sitemap, which already lists every page." };
}

const TABLES = {
  articles: ["article", "articles", "id,title,slug,category,meta_description", (r) => `/blog/${r.slug || r.id}`],
  stories: ["story", "stories", "id,title,slug,category,meta_description", (r) => `${NEWS[r.category] || "/stories/"}${r.slug || r.id}`],
  mcqs: ["mcq", "mcq_sets", "id,title,slug,category,meta_description", (r) => `/mcqs/${r.slug || r.id}`],
  flashcards: ["flashcard", "flashcard_sets", "id,title,slug,category,meta_description", (r) => `/flashcards/${r.slug || r.id}`],
  essays: ["essay", "essays", "id,title,slug,category,meta_description", (r) => `/essays/${r.slug || r.id}`],
};
async function everyUrl({ year, content_type }, db) {
  const urls = [];
  for (const [name, [type, table, columns, path]] of Object.entries(TABLES)) {
    if (content_type && content_type !== "all" && content_type !== name) continue;
    for (let from = 0; from < 20000; from += 1000) {
      let q = db.from(table).select(columns).eq("published", true).is("deleted_at", null).order("id").range(from, from + 999);
      if (yearOf(year)) q = q.like("category", `${yearOf(year)}:%`);
      const rows = got(await q, `Could not read ${name}`) || [];
      for (const r of rows) urls.push({ type, id: r.id, title: r.title, url: addressOf(path(r)), has_meta: Boolean(r.meta_description) });
      if (rows.length < 1000) break;
    }
  }
  const batches = [];
  for (let i = 0; i < urls.length; i += 200) batches.push({ batch_number: batches.length + 1, count: Math.min(200, urls.length - i), urls: urls.slice(i, i + 200) });
  return { total: urls.length, batch_count: batches.length, batches, base_url: MAIN };
}
export async function indexing(body, db) {
  switch (body.action) {
    // the address of the site is fixed in the code: typing another one here once put wrong addresses into every page
    case "get_config": case "set_config": return { base_url: MAIN, success: true };
    case "list_all_urls": return everyUrl(body, db);
    case "auto_index": case "submit_to_google": return announce(body.urls);
    default: return fail("Unknown action.");
  }
}

// ── tidying ─────────────────────────────────────────────────────────────
const RAW_AFTER = { published: false, is_raw: true };
export function lookAt(a) {
  const text = a.content || "", issues = [], fixes = {};
  const say = (issue, key, value = true) => { issues.push(issue); if (key) fixes[key] = value; };
  if (!String(a.title || "").trim()) say("Missing title", "new_title", inferTitleFromContent(text));
  if (text.replace(/\s/g, "").length < 40) say("Empty or nearly empty", "move_to_raw");
  const essay = looksLikeEssayContent(text);
  if (!essay && (isMcqContent(text) || /\bmcqs?\b|multiple\s+choice/i.test(a.title || ""))) {
    const n = extractMcqs(text.slice(0, 200000)).length;
    if (n >= 3) { say(`Holds ${n} multiple-choice questions with answers`, "migrate_mcqs"); fixes.mcq_count = n; }
  }
  if (!a.category || /^uncategori[sz]ed$/i.test(a.category)) { const unit = detectBestCategory(a.title || "", text); if (unit) say(`No unit: looks like "${unit}"`, "new_category", unit); }
  const title = normalizeTitle(a.title || ""); if (a.title && title !== a.title) say("The title can be tidied", "new_title", title);
  const tidy = cleanContent(text); if (tidy.replace(/\s/g, "") !== text.replace(/\s/g, "") || /\n{4,}/.test(text)) say("Stray symbols or spacing", "fix_formatting");
  const words = text.split(/\s+/).filter(Boolean).length; if (words < 100 && words > 5) say(`Very short (${words} words)`);
  return { id: a.id, title: a.title, category: a.category, issues, fixes, word_count: words };
}
async function fixOne(a, fixes, db) {
  const changes = [], now = {}, name = clip(a.title, 80);
  if (fixes.move_to_raw || fixes.delete_empty) { await save(db, "articles", a, RAW_AFTER, `Moved "${name}" to Raw.`); return { success: true, changes: ["Moved to Raw (taken off the site)"], moved_to_raw: true }; }
  if (fixes.migrate_mcqs || fixes.migrate_essays) {
    const questions = extractMcqs(a.content || ""), written = extractEssays(a.content || ""), many = written.saqs.length + written.laqs.length;
    const asEssay = many >= 3 && (fixes.migrate_essays || (fixes.auto_route_essay && looksLikeEssayContent(a.content || "") && questions.length < 8));
    if (asEssay) {
      got(await db.from("essays").insert({ slug: slugFor(a.title), title: normalizeTitle(a.title), short_answer_questions: written.saqs, long_answer_questions: written.laqs, category: a.category, published: true, article_id: a.id }), "Could not make the essay page");
      await save(db, "articles", a, RAW_AFTER, `"${name}" became an essay page; the note is kept in Raw.`);
      return { success: true, changes: [`Made an essay page with ${many} questions; the note is kept in Raw`], migrated_essays: true, deleted_article: true };
    }
    if (questions.length >= 3) {
      got(await db.from("mcq_sets").insert({ slug: slugFor(a.title), title: normalizeTitle(a.title), questions, published: true, original_notes: "", category: a.category, access_password: "" }), "Could not make the question page");
      await save(db, "articles", a, RAW_AFTER, `"${name}" became a question set; the note is kept in Raw.`);
      return { success: true, changes: [`Made a question set with ${questions.length} questions; the note is kept in Raw`], migrated_mcqs: questions.length, deleted_article: true };
    }
    if (fixes.fallback_to_raw) return { success: true, changes: ["No questions with marked answers were found, so the note was left as it is"] };
  }
  if (fixes.clean_emojis || fixes.fix_formatting) { now.content = cleanContent(a.content || ""); changes.push("Tidied symbols and spacing"); }
  if (fixes.new_category) { now.category = one(fixes.new_category, 120); changes.push(`Unit: ${now.category}`); }
  if (fixes.new_title) { now.title = one(fixes.new_title, 160); changes.push("Tidied the title"); }
  if (Object.keys(now).length) await save(db, "articles", a, now, `Tidied "${name}".`);
  return { success: true, changes };
}
export async function tidy(body, db, token) {
  const columns = "id,title,category,content,published,is_raw";
  if (body.action === "fix") {
    const a = got(await db.from("articles").select(columns).eq("id", body.article_id).maybeSingle(), "Could not open the note") || fail("This note was not found.", 404);
    return fixOne(a, body.fixes || {}, db);
  }
  const ai = body.action === "ai_fix_batch", size = Math.min(ai ? 2 : 40, Math.max(1, Number(body.batch_size) || 20));
  let q = db.from("articles").select(columns).eq("published", true).is("deleted_at", null).order("id").limit(body.action === "scan" ? 40 : size);
  if (yearOf(body.year)) q = q.like("category", `${yearOf(body.year)}:%`);
  if (body.cursor) q = q.gt("id", body.cursor);
  const rows = got(await q, "Could not read the posts") || [];
  const page = { processed: rows.length, next_cursor: rows.at(-1)?.id || null, done: rows.length < (body.action === "scan" ? 40 : size) };
  if (body.action === "scan") return { ...page, results: rows.map(lookAt).filter((r) => r.issues.length) };
  const count = { fixed: 0, failed: 0, skipped: 0, migrated: 0 }, log = [];
  for (const a of rows) {
    const seen = lookAt(a);
    const wanted = body.action === "migrate_mcqs" ? (seen.fixes.migrate_mcqs ? { migrate_mcqs: true } : null)
      : body.action === "fix_all_safe" ? (seen.fixes.fix_formatting ? { fix_formatting: true } : null)
      : ["cleanup_non_ai_batch", "ai_fix_batch"].includes(body.action) ? (({ fix_formatting, new_title, new_category }) => (fix_formatting || new_title || new_category ? { fix_formatting, new_title, new_category } : null))(seen.fixes) : fail("Unknown action.");
    try {
      if (ai && seen.word_count > 120 && (a.content.match(/^#{2,3}\s/gm) || []).length < 2) {
        const better = await upgrade({ id: a.id, type: "format" }, db, token);
        await apply({ id: a.id, content: better.improved_content, title: a.title }, db);
        count.fixed++; log.push({ id: a.id, title: a.title, action: "updated" });
      } else if (!wanted) count.skipped++;
      else { const r = await fixOne(a, wanted, db); if (r.migrated_mcqs) count.migrated++; else count.fixed++; log.push({ id: a.id, title: a.title, action: r.migrated_mcqs ? "migrated_mcq" : "updated", details: r.changes.join(", ") }); }
    } catch (error) { count.failed++; log.push({ id: a.id, title: a.title, action: `not changed: ${error.message}` }); }
  }
  return { ...page, ...count, updated: count.fixed, migrated_mcqs: count.migrated, migrated_essays: 0, deleted: 0, migratedArticles: log.filter((l) => l.action === "migrated_mcq").map((l) => l.title), processed_articles: log };
}

// ── errors pasted from Search Console ───────────────────────────────────
export async function seoErrors(body, db, token) {
  if (body.action === "diagnose") return diagnose(body, db);
  if (body.action !== "fix") fail("Unknown action.");
  const said = [], undo = [];
  if (body.redirects?.length || body.gone?.length || body.remove?.length) {
    const { old, now } = await saveRules(body, db);
    undo.push({ table: "app_settings", id: "page_rules", old: { value: JSON.stringify(old) } });
    const added = Object.keys(now.redirects).filter((k) => old.redirects[k] !== now.redirects[k]), closed = now.gone.filter((g) => !old.gone.includes(g));
    if (added.length) said.push(`${added.length} old address${added.length === 1 ? "" : "es"} now lead${added.length === 1 ? "s" : ""} to the right page: ${added.slice(0, 5).map((k) => `${k} → ${now.redirects[k]}`).join("; ")}`);
    if (closed.length) said.push(`${closed.length} address${closed.length === 1 ? "" : "es"} marked as gone for good`);
    if (body.remove?.length) said.push(`${body.remove.length} rule${body.remove.length === 1 ? "" : "s"} removed`);
    if (!said.length) said.push("Those rules were already in place");
  }
  const ids = (body.rewrite || []).filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 12);
  if (ids.length) {
    const rows = got(await db.from("articles").select(`${SEO_COLUMNS},content`).in("id", ids), "Could not read the posts") || [];
    const done = await writeSeo(rows, { og_image_url: true }, true, db, token);
    said.push(`${done.filter((d) => d.action.startsWith("updated")).length} search titles and descriptions rewritten`);
  }
  if (body.announce?.length) { const r = await announce(body.announce); said.push(`${r.submitted} page${r.submitted === 1 ? "" : "s"} sent to the other search engines`); }
  if (undo.length) await db.rpc("admin_agent_log", { p_capability: "page_rules", p_summary: said.join(". ").slice(0, 590), p_detail: {}, p_undo: { type: "rows", items: undo } });
  return { success: true, text: `${said.join(". ") || "Nothing needed a change"}. Address rules work on every site within two minutes, also for visitors who come later.` };
}

export const ADMIN_JOBS = {
  "seo-errors": seoErrors,
  "content-upgrade": contentUpgrade, "google-indexing": indexing, "bulk-cleanup": tidy, "seo-batch-update": (body, db, token) => seoBatch(body, db, token) };
export default async function adminContent(req, res, name) {
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return res.status(401).json({ error: "Your login has expired. Sign in again." });
  if (!(await isNeonAdmin(token))) return res.status(403).json({ error: "Administrators only." });
  let body = {}; try { body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {}; } catch { return res.status(400).json({ error: "The request could not be read." }); }
  try { return res.status(200).json(await ADMIN_JOBS[name](body, dbFor(token), token)); }
  catch (error) { console.error("[admin-content]", name, body.action, error?.message); return res.status(error?.status || 500).json({ error: String(error?.message || "Something went wrong. Nothing was changed.").slice(0, 300) }); }
}
