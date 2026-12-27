// The health news desk. Every few hours it reads about thirty trusted sites, finds the events that matter most to readers in Kenya and beyond,
// and publishes our own full explainer on each. "--look" only lists what it would write.
import fs from "node:fs";
import { SOURCES } from "./sources.mjs";
import { pageText, pickEvents, readFeed } from "./pick.mjs";
import { findPictures } from "./pictures.mjs";
import { maintenanceRequest } from "../topics/maintenance-client.mjs";
import { stage } from "../workflows/outcome.mjs";

const look = process.argv.includes("--look");
const guideRun = process.argv.includes("--guide");
const MOST = Number(process.env.NEWS_PER_RUN || 4), DAY_LIMIT = Number(process.env.NEWS_PER_DAY || 24), DAY_GOAL = Number(process.env.NEWS_DAY_GOAL || 18);
const AGENT = { "User-Agent": "Mozilla/5.0 (compatible; OmpathStudyNews/1.0; +https://www.ompathstudy.com)", Accept: "application/rss+xml, application/atom+xml, application/xml, application/json, text/html;q=0.8, */*;q=0.5" };
// Used when nothing fits the story itself, so that every report has a picture of its own.
const ALWAYS = ["hospital ward Africa", "medical laboratory scientist microscope", "health clinic Kenya", "vaccination clinic", "blood sample laboratory", "stethoscope doctor patient", "nurse hospital Africa", "hospital building Kenya", "community health worker", "pharmacy medicines", "medical students training", "ambulance Africa", "maternity ward", "children health clinic Africa"];
const get = async (url) => { const r = await fetch(url, { headers: AGENT, redirect: "follow", signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); };
const note = (line) => { console.log(line); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n"); };

const AFRICA = /\b(?:Africa|Uganda|Tanzania|Rwanda|Burundi|Ethiopia|Somalia|Sudan|Congo|DRC|Nigeria|Ghana|Senegal|Mali|Niger|Chad|Cameroon|Gabon|Angola|Zambia|Zimbabwe|Malawi|Mozambique|Botswana|Namibia|Lesotho|Eswatini|Madagascar|Egypt|Libya|Tunisia|Algeria|Morocco|Mauritania|Gambia|Guinea|Sierra Leone|Liberia|Ivory Coast|Togo|Benin|Burkina Faso|Eritrea|Djibouti)\b/i;
const topicIndex = JSON.parse(fs.readFileSync(new URL("../../public/topics/index.json", import.meta.url), "utf8"));
const topicsFor = (words) => {
  const out = [];
  for (const w of words) for (const t of topicIndex) if (out.length < 4 && t.n.toLowerCase().split(/[^a-z]+/).join(" ").includes(w.toLowerCase()) && !out.includes(t.s)) out.push(t.s);
  return out;
};

async function withText(items) {
  const out = [];
  for (const i of items) {
    let text = i.text || "";
    try { const page = pageText(await get(i.url)); if (page.length > text.length) text = page; } catch { /* the feed's own summary is used */ }
    if (text.length > 200) out.push({ name: i.name, url: i.url.replace(/^http:/, "https:"), title: i.title, date: i.date, text, official: i.official });
  }
  return out;
}

async function publish(job, used) {
  const { sources } = job;
  let { report, problems } = await maintenanceRequest("news-draft", { title: job.title, kind: job.kind, section: job.section, sources });
  // Missing parts are written on their own; anything else is corrected in the text.
  const short = (list) => list.some((p) => /words; at least|headed sections|"For medical students"/.test(p));
  let reworded = 0;
  const step = () => problems.some((p) => /^Too close/.test(p)) ? maintenanceRequest("news-reword", { report, sources, last: ++reworded > 1 })
    : short(problems) && report.body ? maintenanceRequest("news-grow", { kind: job.kind, report, sources })
    : maintenanceRequest("news-draft", { title: job.title, kind: job.kind, section: job.section, sources, ...(report.body ? { report, issues: problems } : {}) });
  const mend = async () => { for (let round = 0; problems.length && round < 5; round++) ({ report, problems } = await step()); };
  await mend();
  if (problems.length) throw new Error(`held: ${problems.join(" ")}`);
  let review = await maintenanceRequest("news-check", { report, sources });
  if (!review.important && !job.kind && !relaxed) throw new Error("held: the reviewer judged it not significant enough");
  if (review.issues.length) {
    ({ report, problems } = await maintenanceRequest("news-draft", { kind: job.kind, section: job.section, report, issues: review.issues, sources }));
    await mend();
    if (problems.length) throw new Error(`held: ${problems.join(" ")}`);
    review = await maintenanceRequest("news-check", { report, sources });
    if (review.issues.length) throw new Error(`held: ${review.issues[0]}`);
  }
  const pictures = await findPictures([...job.pictures, ...ALWAYS], used);
  if (!pictures.length) throw new Error("Picture search timeout: a report is never published without a picture.");
  return maintenanceRequest("news-save", { report, sources, event: job.event, topics: job.topics, pictures });
}

const run = stage(guideRun ? "Study and career guides" : "Health news desk");
const { reports: known = [] } = look && !process.env.GITHUB_ACTIONS ? {} : await maintenanceRequest("news-known");
const used = new Set(known.flatMap((k) => k.pictures || []));
let jobs = [], room = 1, relaxed = false;

/** The next health explainer whose official pages can be read. They fill quiet hours, so that a day does not depend on how much happened. */
const explainers = JSON.parse(fs.readFileSync(new URL("./health-guides.json", import.meta.url), "utf8")).filter((g) => !known.some((k) => k.event === g.event));
async function nextExplainer() {
  while (explainers.length) {
    const g = explainers.shift();
    const sources = await withText(g.urls.map((url) => ({ url, name: "World Health Organization", title: g.title, official: true })));
    if (sources.reduce((n, s) => n + s.text.length, 0) > 2500) return { ...g, kind: "health", section: "health", sources, topics: topicsFor(g.words) };
    note(`- Not enough to read for "${g.title}"`);
  }
  return null;
}

if (guideRun) {
  const plan = JSON.parse(fs.readFileSync(new URL("./guides.json", import.meta.url), "utf8")).filter((g) => !known.some((k) => k.event === g.event));
  for (const g of plan) {
    if (jobs.length) break;
    const sources = await withText(g.urls.map((url) => ({ url, name: new URL(url).hostname.replace(/^www\./, ""), title: g.title, official: true })));
    if (sources.reduce((n, s) => n + s.text.length, 0) > 1500) jobs.push({ ...g, kind: "guide", sources, topics: [] });
    else note(`- Not enough to read for the guide "${g.title}"`);
  }
} else {
  const items = [];
  const results = await Promise.all(SOURCES.map(async (s) => { try { return [s, readFeed(s, await get(s.url))]; } catch (e) { return [s, [], String(e.message).slice(0, 60)]; } }));
  for (const [s, list, error] of results) { items.push(...list); if (!list.length) note(`- ${s.name}: ${error || "nothing readable"}`); }
  const working = results.filter(([, l]) => l.length).length;
  note(`Read ${items.length} items from ${working} of ${SOURCES.length} sites.`);
  if (working < 5) { console.error("Too few sites answered."); process.exit(1); }
  const today = known.filter((k) => Date.now() - k.time < 86_400_000).length;
  // Behind the day's goal, smaller stories are taken too. They still need an official source or two separate sites, and pass every other check.
  const behind = today < DAY_GOAL;
  relaxed = behind;
  room = Math.max(0, Math.min(MOST, DAY_LIMIT - today));
  note(`${today} reports in the last 24 hours, goal ${DAY_GOAL}${behind ? ": taking smaller stories as well" : ""}.`);
  // Spare stories are kept ready, because some are held back by the checks.
  const events = pickEvents(items, { known, max: look ? 12 : room * 3, ...(behind ? { least: 28, days: 7 } : {}) });
  for (const e of events) {
    note(`- ${e.score} ${e.event}: ${e.title} (${e.items.map((i) => i.name).join(", ")})`);
    if (look) continue;
    const sources = await withText(e.items.slice(0, 4));
    const lead = e.items[0], illness = lead.diseases[0] || "";
    const where = lead.counties[0] || lead.places[0] || (e.kenya ? "Kenya" : "");
    jobs.push({ title: e.title, event: e.event, section: e.kenya ? "kenya" : AFRICA.test(`${e.title} ${e.items.map((i) => i.places.join(" ")).join(" ")}`) ? "africa" : "world", sources, topics: topicsFor(lead.diseases), pictures: [illness && `${illness} micrograph`, illness && `${illness} ${where}`, illness, `health workers ${where || "Africa"}`, `hospital ${where || "Africa"}`].filter(Boolean) });
  }
}

if (!look) {
  let published = 0, tried = 0;
  const queue = [...jobs];
  while (published < room && tried < 14) {
    let job = queue.shift();
    if (!job && !guideRun && relaxed) job = await nextExplainer();
    if (!job) break;
    tried++;
    try { const r = await publish(job, used); run.done(); if (r.saved) published++; note(r.saved ? `Published https://www.ompathstudy.com/news/${r.slug}` : `Skipped: ${r.skipped}`); }
    catch (error) { note(`Not published, ${job.title}: ${String(error.message).slice(0, 200)} [${run.miss(error)}]`); }
  }
  run.finish();
}
