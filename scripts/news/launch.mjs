// The first articles of the health news section, kept as text files in scripts/news/launch. This checks them with the desk's own rules and
// writes the file the local preview reads. "--sql" prints the statement that puts them into the live table.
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
if (process.argv.includes("--sql")) {
  const q = (v) => (v == null ? "NULL" : typeof v === "number" ? v : `$q$${v}$q$`);
  for (const r of rows) console.log(`INSERT INTO public.stories (title,slug,content,category,published,created_at,meta_title,meta_description,cover_image_url,og_image_url,reading_time_minutes,tags) SELECT ${[r.title, r.slug, r.content, r.category].map(q).join(",")},true,${q(r.created_at)},${[r.meta_title, r.meta_description, r.cover_image_url, r.og_image_url, r.reading_time_minutes].map(q).join(",")},ARRAY[${r.tags.map(q).join(",")}]::text[] WHERE NOT EXISTS (SELECT 1 FROM public.stories WHERE slug=${q(r.slug)});`);
} else fs.writeFileSync(new URL("../../src/data/newsLaunch.json", import.meta.url), JSON.stringify(rows));
if (bad) process.exit(1);
