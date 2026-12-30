// What people look up: how often each of our topics was read on English Wikipedia in the last 60 days (open figures, no key).
// The topic writer and the picture finder serve the most wanted topics first. Refreshed when the file is older than 30 days.  node scripts/topics/demand.mjs [--force]
import fs from "node:fs";
import { pathToFileURL } from "node:url";

export const DEMAND_FILE = "src/data/topicDemand.json";
const API = "https://en.wikipedia.org/w/api.php";
const AGENT = "TopicDemand/1.0 (medical education site; one batch a month)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Adds one answer of the API to the totals, following its own renames (capital letters, redirects). */
export function readViews(data, asked, totals) {
  const next = new Map();
  for (const x of [...(data?.query?.normalized ?? []), ...(data?.query?.redirects ?? [])]) next.set(x.from, x.to);
  const byTitle = new Map(Object.values(data?.query?.pages ?? {}).map((p) => [p.title, p]));
  for (const { slug, title } of asked) {
    let t = title; for (let i = 0; i < 4 && next.has(t); i++) t = next.get(t);
    const views = Object.values(byTitle.get(t)?.pageviews ?? {}).reduce((n, v) => n + (Number(v) || 0), 0);
    if (views) totals[slug] = Math.max(totals[slug] ?? 0, views);
  }
}

async function main() {
  let old = null; try { old = JSON.parse(fs.readFileSync(DEMAND_FILE, "utf8")); } catch { /* first time */ }
  if (old && !process.argv.includes("--force") && Date.now() - Date.parse(old.day) < 30 * 86_400_000) { console.log("The figures are still fresh:", old.day); return; }
  const topics = JSON.parse(fs.readFileSync("public/topics/index.json", "utf8")).map((t) => ({ slug: t.s, title: String(t.n).replace(/[#<>[\]|{}_]/g, " ").replace(/\s+/g, " ").trim() })).filter((t) => t.title);
  const totals = {};
  let missed = 0;
  for (let i = 0; i < topics.length; i += 50) {
    // only the first letter counts as written; "Septic Shock" is filed as "Septic shock", so both spellings are asked
    const part = topics.slice(i, i + 50);
    const small = part.map((t) => ({ ...t, title: t.title[0] + t.title.slice(1).replace(/\b[A-Z][a-z]+/g, (w) => w.toLowerCase()) }));
    for (const step of [small, part]) {
      const asked = step.filter((t) => !totals[t.slug]);
      if (!asked.length) continue;
      let more = {};
      for (let page = 0; page < 12; page++) {
        const q = new URLSearchParams({ action: "query", format: "json", redirects: "1", prop: "pageviews", pvipdays: "60", titles: [...new Set(asked.map((a) => a.title))].join("|"), maxlag: "5", ...more });
        let data = null;
        for (let n = 0; n < 3 && !data; n++) {
          try { const r = await fetch(API, { method: "POST", headers: { "user-agent": AGENT, "content-type": "application/x-www-form-urlencoded" }, body: q, signal: AbortSignal.timeout(20_000) }); const j = r.ok ? await r.json() : null; data = j && !j.error ? j : null; } catch { /* try again */ }
          if (!data) await sleep(3000 * (n + 1));
        }
        if (!data) { missed++; break; }
        readViews(data, asked, totals);
        if (!data.continue) break;
        more = data.continue;
        await sleep(300);
      }
    }
  }
  if (missed > topics.length / 100) { console.log(`Too many answers missing (${missed}); the old figures stay.`); return; }
  fs.writeFileSync(DEMAND_FILE, JSON.stringify({ day: new Date().toISOString().slice(0, 10), views: Object.fromEntries(Object.entries(totals).sort((a, b) => b[1] - a[1])) }) + "\n");
  console.log(`Figures for ${Object.keys(totals).length} of ${topics.length} topics. Most wanted: ${Object.keys(totals).sort((a, b) => totals[b] - totals[a]).slice(0, 12).join(", ")}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
