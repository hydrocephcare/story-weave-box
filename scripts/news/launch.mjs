// The first articles of the health news section, kept as text files in scripts/news/launch. This checks them with the desk's own rules and
// writes src/data/newsLaunch.json. "--publish" (in the news workflow) asks the site to publish the articles of that file which are not there yet.
import fs from "node:fs";
import { readReport, toStoryRow } from "../../api/_lib/newsHtml.js";
import { problemsWith, wordCount } from "../../api/_lib/newsRules.js";
const dir = new URL("./launch/", import.meta.url);
const ORDER = ["kenya-ebola-outbreak-over", "medical-schools-kenya", "drc-ebola", "lenacapavir-kenya", "nipah-india", "interns-2026", "malaria-2026", "mers-china", "sha-kenya", "mbchb-requirements-cost", "mpox-germany"];
const start = Date.parse("2026-12-27T09:00:00+03:00");
let bad = 0;
const used = new Set();
export const rows = ORDER.map((name, i) => {
  const r = readReport(fs.readFileSync(new URL(name + ".md", dir), "utf8"));
  const issues = problemsWith(r, null);
  for (const p of r.pictures) { if (used.has(p.url)) issues.push(`Picture used twice: ${p.url}`); used.add(p.url); }
  if (issues.length) { bad++; console.error(name, issues); }
  const row = toStoryRow(r);
  console.error(`${String(wordCount(r.body)).padStart(5)} words, ${r.pictures.length} pictures, ${r.sources.length} sources  ${r.title}`);
  return { id: `00000000-0000-4000-8000-0000000000${String(i + 10)}`, created_at: new Date(start - i * 47 * 60000).toISOString(), ...row };
});
if (process.argv.includes("--publish")) {
  if (bad) process.exit(1);
  const { maintenanceRequest } = await import("../topics/maintenance-client.mjs");
  const r = await maintenanceRequest("news-launch");
  console.log(`Published ${r.saved.length}, already there ${r.already}, held ${r.held.length}\n${r.saved.map((x) => "https://www.ompathstudy.com/news/" + x).join("\n")}`);
} else fs.writeFileSync(new URL("../../src/data/newsLaunch.json", import.meta.url), JSON.stringify(rows));
if (bad) process.exit(1);
