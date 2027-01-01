// The daily desk of OmpathPulse. It reads the sites in sources.mjs, takes out new calls and events, has their facts checked against the page, publishes them,
// looks again at those that are open, and reads what students sent. "--look" only shows what every site gives and what would be read.
import fs from "node:fs";
import { SOURCES } from "./sources.mjs";
import { callsOn, choose, linksOf, officialLink, saysClosed } from "./pick.mjs";
import { feedOnPage, pageText, readFeed } from "../news/pick.mjs";
import { findPictures } from "../news/pictures.mjs";
import { maintenanceRequest } from "../topics/maintenance-client.mjs";
import { stage } from "../workflows/outcome.mjs";
import { dayInText } from "../../api/_lib/nextDesk.js";
import { isOpen } from "../../src/next/rules.js";

const look = process.argv.includes("--look"), MOST = Number(process.env.NEXT_PER_RUN || 22), DAY = 86_400_000;
const AGENT = { "User-Agent": "Mozilla/5.0 (compatible; OmpathPulse/1.0; +https://pulse.ompathstudy.com)", Accept: "text/html,application/rss+xml,application/xml;q=0.9,*/*;q=0.5" };
const get = async (url) => { const r = await fetch(url, { headers: AGENT, redirect: "follow", signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); if (/pdf|image|octet/.test(r.headers.get("content-type") || "")) throw new Error("not a page"); return (await r.text()).slice(0, 1_500_000); };
const note = (line) => { console.log(line); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n"); };
const run = stage("OmpathPulse desk");

async function read(s) {
  if (s.kind === "page") return callsOn(await get(s.url), s);
  let raw; try { raw = await get(s.url); } catch (e) { if (!/HTTP (404|410)/.test(e.message)) throw e; const home = new URL("/", s.url).href, html = await get(home), moved = feedOnPage(html, home); if (!moved) return callsOn(html, { ...s, url: home }); raw = await get(moved); }
  return readFeed(s, raw).map((i) => ({ ...i, country: s.country }));
}
/** The text and links of a page, and of the organiser's page behind it when there is one. */
async function open(url) {
  const html = await get(url), first = { text: pageText(html), links: linksOf(html, url) }, official = officialLink(first.links, url);
  let text = first.text; const links = [...first.links.filter((l) => l.text.length > 3)];
  if (official) { links.unshift(official); try { const more = await get(official.url); text = `${text.slice(0, 7000)}\nORGANISER'S PAGE\n${pageText(more).slice(0, 4500)}`; links.push(...linksOf(more, official.url).filter((l) => /apply|register|form|submit/i.test(l.text)).slice(0, 12)); } catch { /* the article alone is used */ } }
  return { text, links: links.slice(0, 60) };
}

if (process.argv.includes("--launch")) { note(`Added ${(await maintenanceRequest("next-launch")).added} checked by hand.`); process.exit(0); }
const sentOnly = process.argv.includes("--sent");
if (!look) {
  const waiting = await maintenanceRequest("next-sent");
  if (waiting.groups) for (const line of (await maintenanceRequest("next-groups")).done) note(line);
  if (sentOnly && !waiting.opportunities) { note("Nothing else was sent."); process.exit(0); }
}
const { rows = [] } = await maintenanceRequest("next-known").catch((e) => { if (look) { note(`Known list: ${e.message}`); return {}; } throw e; });
const used = new Set(rows.map((r) => r.picture).filter(Boolean)), items = [];
// six at a time, and once more for one that did not answer: all at once, the last ones were never reached
const SITES = sentOnly ? [] : SOURCES, results = Array(SITES.length); let at = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (at < SITES.length) {
    const i = at++, s = SITES[i];
    for (let go = 0; go < 2; go++) {
      try { results[i] = [s, await read(s)]; break; } catch (e) { results[i] = [s, [], String(e.cause?.code || e.message).slice(0, 60)]; if (/HTTP 4/.test(e.message)) break; await new Promise((r) => setTimeout(r, 2500)); }
    }
  }
}));
for (const [s, list, error] of results) { items.push(...list); if (look || !list.length) note(`- ${s.name}: ${list.length ? `${list.length} read` : error || "nothing found"}${look && list[0] ? `, first: ${list[0].title.slice(0, 80)}` : ""}`); }
note(`${results.filter(([, l]) => l.length).length} of ${SOURCES.length} sites gave ${items.length} items. ${rows.filter((r) => r.status === "published").length} are published.`);
const jobs = choose(items, rows.flatMap((r) => [r.link_key]).filter(Boolean), { most: look ? 40 : MOST });
if (look) { for (const j of jobs) note(`  ${j.score} ${j.name}: ${j.title.slice(0, 110)} ${j.url}`); process.exit(0); }

const USUAL = { conference: "medical conference audience", hackathon: "students computer workshop", scholarship: "university graduation ceremony", fellowship: "research laboratory scientist", job: "hospital health workers", volunteer: "medical camp community health", course: "medical training simulation", competition: "student poster presentation", exchange: "university students campus", grant: "medical research laboratory" };
async function picture(row) { const [p] = await findPictures([row.picture, row.place.split(",").pop().trim() && `${row.place.split(",").pop().trim()} city`, USUAL[row.kind] ?? "medical students"].filter(Boolean), used, { wait: 1500 }).catch(() => []); return p ?? null; }
async function handle(job, page) {
  const answer = await maintenanceRequest("next-read", { title: job.title, url: job.url, text: page.text, links: page.links });
  if (!answer.row) { await maintenanceRequest("next-skip", { id: job.id, url: job.url, title: job.title, note: answer.reason }); return note(`Left out, ${job.title.slice(0, 90)}: ${answer.reason}`); }
  const saved = await maintenanceRequest("next-save", { id: job.id, row: answer.row, source_url: job.url, source_name: job.name, image: await picture(answer.row) });
  note(saved.saved ? `Published https://pulse.ompathstudy.com/opportunities/${saved.slug}` : `Skipped, ${job.title.slice(0, 90)}: ${saved.skipped}`);
}

// 1. those that are open: still there, still the same dates
const due = sentOnly ? [] : rows.filter((r) => r.status === "published" && isOpen(r) && Date.now() - Date.parse(r.checked_at) > 3 * DAY).sort((a, b) => Date.parse(a.checked_at) - Date.parse(b.checked_at)).slice(0, 40);
let reread = 0;
for (const r of due) {
  try {
    let html; try { html = await get(r.source_url); } catch (e) { const gone = /HTTP (404|410)/.test(e.message); await maintenanceRequest("next-checked", { id: r.id, closed: gone && r.note === "missing once", note: gone ? "missing once" : "" }); if (gone) note(`Page is missing: ${r.title}`); continue; }
    const text = pageText(html), last = r.closes_on || r.starts_on, same = text.length < 500 || !last || dayInText(last, text);
    if ((!saysClosed(text) && same) || reread >= 5) { await maintenanceRequest("next-checked", { id: r.id }); continue; }
    reread++;
    const a = await maintenanceRequest("next-read", { title: r.title, url: r.source_url, text, links: linksOf(html, r.source_url) }), closed = saysClosed(text) && /clos|ended|passed/i.test(a.reason ?? "");
    const moved = a.row && ((a.row.closes_on && a.row.closes_on !== r.closes_on) || (a.row.starts_on && a.row.starts_on !== r.starts_on));
    await maintenanceRequest("next-checked", { id: r.id, closed, ...(moved ? { row: { ...a.row, closes_on: a.row.closes_on ?? null } } : {}) });
    if (closed || moved) note(`${closed ? "Closed" : "New dates"}: ${r.title}`);
  } catch (e) { note(`Could not look again at ${r.title}: ${String(e.message).slice(0, 120)}`); }
}
// 2. what students sent, then what the sites have
const sent = rows.filter((r) => r.status === "pending" && !r.note.startsWith("needs a person")).slice(0, 10).map((r) => ({ id: r.id, title: r.title, url: r.source_url, words: r.summary, name: "Sent by a reader" }));
let busy = 0;
for (const job of [...sent, ...jobs]) {
  if (busy >= 2) { note("The writer has no allowance left; the rest waits for the next run."); break; }
  try {
    let page = null; if (job.url) try { page = await open(job.url); } catch (e) { if (!job.id) { note(`Page did not open, ${job.title.slice(0, 90)}: ${String(e.message).slice(0, 60)}`); continue; } }
    if (!page || page.text.length < 300) { if (job.id) { await maintenanceRequest("next-skip", { id: job.id, note: "needs a person: the link cannot be read" }); note(`Waits for the administrator: ${job.title}`); } else note(`Too little to read: ${job.title.slice(0, 90)}`); continue; }
    if (job.id) { page.text = `${job.words}\n${page.text}`; }
    await handle(job, page); run.done(); busy = 0;
  } catch (error) { const kind = run.miss(error); note(`Not read, ${job.title.slice(0, 90)}: ${String(error.message).slice(0, 160)} [${kind}]`); if (kind === "deferred") busy++; }
}
run.finish();
