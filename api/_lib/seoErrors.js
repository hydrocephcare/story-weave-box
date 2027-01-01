// The administrator pastes what Google Search Console (or another checker) says; every address in it is opened as Google would open it, and the answer
// says in plain words what is wrong and what puts it right. Repairs that belong to an address (moved, gone) are kept as page rules, which the front
// door of every site (functions/_middleware.ts) reads, so they also hold for visitors and search engines that come later.
import { MAIN, SITES, addressOf } from "../../src/lib/hosts.js";
import { RULES_KEY, cleanPath, mergeRules, readRules } from "../../functions/_lib/pageRules.js";

const HOSTS = new Set(["ompathstudy.com", "stories.ompathstudy.com", new URL(MAIN).hostname, ...Object.values(SITES).map((s) => s.host)]);
const GOOGLE = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

/** What the pasted words are about. The first fitting line wins. */
const KINDS = [
  ["not_found", /not found \(404\)|\b404\b|soft 404/i], ["server", /server error|\b5xx\b|\b50[0-4]\b/i],
  ["canonical", /canonical/i], ["redirect", /page with redirect|redirect error/i], ["noindex", /noindex/i], ["robots", /blocked by robots/i],
  ["waiting", /(?:crawled|discovered)\s*[-–—]\s*currently not indexed/i], ["text", /(?:title|description|heading|h1)/i],
];
export const kindOf = (text) => KINDS.find(([, re]) => re.test(text))?.[0] || "";

/** Every address of ours in the pasted text, full or only the path. */
export function addressesIn(text, most = 24) {
  const out = new Set();
  for (const m of String(text).matchAll(/https?:\/\/[^\s"'<>),;|]+/g)) { try { const u = new URL(m[0]); if (HOSTS.has(u.hostname)) out.add(u.href); } catch { /* not an address */ } }
  for (const m of String(text).matchAll(/(?:^|[\s"'(,;|])(\/[a-z][a-z0-9%._~-]*(?:\/[a-z0-9%._~-]+)*)/gim)) out.add(addressOf(m[1]));
  return [...out].slice(0, most);
}

const attr = (tag, name) => new RegExp(`\\b${name}=["']([^"']*)["']`, "i").exec(tag || "")?.[1] || "";
export function readHead(html) {
  const metas = html.match(/<meta\b[^>]*>/gi) || [], meta = (n) => attr(metas.find((m) => new RegExp(`name=["']${n}["']`, "i").test(m)), "content");
  return {
    title: (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim(),
    description: meta("description"), robots: meta("robots"),
    canonical: attr((html.match(/<link\b[^>]*>/gi) || []).find((l) => /rel=["']canonical["']/i.test(l)), "href"),
    words: html.replace(/<(script|style|nav|footer|header)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").split(/\s+/).filter((w) => w.length > 1).length,
  };
}
export async function openAs(url, fetchImpl = fetch) {
  const hops = []; let at = url;
  for (let i = 0; i < 6; i++) {
    const r = await fetchImpl(at, { redirect: "manual", headers: { "user-agent": GOOGLE, accept: "text/html" }, signal: AbortSignal.timeout(20000) }).catch(() => null);
    if (!r) return { url, status: 0, hops, final: at };
    const to = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && to) { at = new URL(to, at).href; hops.push({ status: r.status, to: at }); continue; }
    const html = /html/i.test(r.headers.get("content-type") || "") ? await r.text() : "";
    return { url, status: r.status, hops, final: at, header: r.headers.get("x-robots-tag") || "", ...readHead(html) };
  }
  return { url, status: 310, hops, final: at };
}

const STOP = new Set("the and for with from notes note mcqs mcq questions blog topic part year of in on to a".split(" "));
const words = (s) => [...new Set(decodeURIComponent(String(s)).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w) && !/^[0-9a-f]{6,}$/.test(w)))];
export const likeness = (a, b) => { const x = words(a), y = new Set(words(b)); return x.length ? x.filter((w) => y.has(w)).length / Math.max(x.length, Math.min(y.size, x.length + 2)) : 0; };
const PLACES = [["articles", "/blog/"], ["mcq_sets", "/mcqs/"], ["flashcard_sets", "/flashcards/"], ["essays", "/essays/"], ["topic_pages", "/topic/"]];
/** The live page that is most like a lost address: the same words in its own address, the same kind of page first. */
export async function closest(path, db) {
  const last = path.split("/").filter(Boolean).pop() || "", want = words(last).sort((a, b) => b.length - a.length).slice(0, 3);
  if (!want.length) return "";
  const found = (await Promise.all(PLACES.map(async ([table, base]) => {
    let q = db.from(table).select("slug").or(want.map((w) => `slug.ilike.*${w}*`).join(",")).limit(120);
    q = table === "topic_pages" ? q.eq("status", "published") : q.eq("published", true).is("deleted_at", null);
    const { data } = await q;
    return (data || []).filter((r) => r.slug).map((r) => ({ to: base + r.slug, score: likeness(last, r.slug) + (path.startsWith(base) ? 0.05 : 0) }));
  }))).flat().filter((x) => x.to !== path).sort((a, b) => b.score - a.score);
  return found[0]?.score >= 0.6 ? found[0].to : "";
}

const short = (u) => u.replace(/^https:\/\/www\.ompathstudy\.com/, "").replace(/^https:\/\//, "") || "/";
/** One opened address in plain words, with the repair when there is one. */
export async function judge(page, kind, db) {
  const u = new URL(page.url), path = cleanPath(u.pathname), line = (text, fix) => ({ url: page.url, text: `${short(page.url)}: ${text}`, fix: fix || null, ok: !fix && /^(?:fine|correct)/i.test(text) });
  if (page.status === 0) return line("did not answer within 20 seconds. Ask me to check it again in a few minutes.");
  if (page.status >= 500) return line(`the server answered with error ${page.status} just now. This is a fault on our side, not in the page's text: it is in the error log.`);
  if (page.status === 310) return line("goes round in circles between addresses.", null);
  if (page.status === 404 || page.status === 410) {
    const to = await closest(path, db);
    return to ? line(`is not there any more. The closest live page is ${to}. I can send readers and Google there for good.`, { redirects: [{ from: path, to }] })
      : line("is not there any more and no live page is like it. I can tell Google it is gone for good, and it then drops out of the list by itself.", { gone: [path] });
  }
  if (page.hops.length > 1) return line(`takes ${page.hops.length} jumps before it reaches ${short(page.final)}. One jump is better.`, { redirects: [{ from: path, to: cleanPath(new URL(page.final).pathname), host: new URL(page.final).host }] });
  if (page.hops.length) return line(`correct: it sends people to ${short(page.final)}. "Page with redirect" is not a mistake, and nothing needs fixing.`);
  if (/noindex/i.test(`${page.robots} ${page.header}`)) return line("fine, but hidden from Google on purpose (noindex): it is a private, empty or repeated page.");
  if (page.canonical && cleanPath(new URL(page.canonical, page.url).pathname) !== path) return line(`names ${short(page.canonical)} as the main copy, so Google lists that one. That is correct for a repeated page.`);
  if (!page.canonical) return line("does not name its main address (canonical).", { code: "canonical" });
  const weak = [page.title.length < 15 && "the title is too short", page.title.length > 70 && "the title is too long", (page.description || "").length < 70 && "the description is too short", (page.description || "").length > 170 && "the description is too long"].filter(Boolean);
  if (weak.length) {
    const slug = /^\/blog\/([^/]+)$/.exec(path)?.[1], row = slug ? (await db.from("articles").select("id").eq("slug", decodeURIComponent(slug)).limit(1)).data?.[0] : null;
    return line(`${weak.join(" and ")}.`, row ? { rewrite: [row.id] } : null);
  }
  if (kind === "waiting") return line(page.words < 250 ? `opens well but has only about ${page.words} words, which is why Google waits. It needs more text.` : "fine. Google has seen it and is still deciding, which is normal for a new site. I can tell the other search engines about it now.", page.words < 250 ? null : { announce: [page.url] });
  return line("fine: it opens, has one main address, a good title and a good description. After a repair, press \"Validate fix\" in Search Console.");
}

export async function diagnose({ text }, db) {
  const list = addressesIn(text), kind = kindOf(text);
  if (!list.length) return { kind, pages: [], fixes: null, text: "I could not find an address in that text. In Search Console open the error, copy the list of pages under it (or press Export), and paste it here." };
  const pages = [];
  for (let i = 0; i < list.length; i += 6) pages.push(...await Promise.all(list.slice(i, i + 6).map(async (u) => judge(await openAs(u), kind, db))));
  const all = { redirects: [], gone: [], rewrite: [], announce: [] };
  for (const p of pages) for (const k of Object.keys(all)) if (p.fix?.[k]) all[k].push(...p.fix[k]);
  const fixable = Object.values(all).some((v) => v.length);
  return { kind, pages, fixes: fixable ? all : null, checked: pages.length };
}

/** Saves the address rules. The old rules are returned, for Undo. */
export async function saveRules(change, db) {
  const { data } = await db.from("app_settings").select("value").eq("key", RULES_KEY).maybeSingle();
  const old = readRules(data?.value), now = mergeRules(old, change);
  const { error } = await db.from("app_settings").upsert({ key: RULES_KEY, value: JSON.stringify(now) }, { onConflict: "key" });
  if (error) throw Object.assign(new Error(`The rule could not be saved: ${error.message}`), { status: 502 });
  return { old, now };
}
