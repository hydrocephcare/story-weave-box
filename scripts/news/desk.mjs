// The health news desk. Every few hours it reads about thirty trusted sites, finds the events that matter most to readers in Kenya and beyond,
// and publishes our own full explainer on each. "--look" only lists what it would write.
import fs from "node:fs";
import { SOURCES } from "./sources.mjs";
import { pageText, countDay, feedOnPage, isAbout, pickEvents, readFeed } from "./pick.mjs";
import { findPictures } from "./pictures.mjs";
import { maintenanceRequest } from "../topics/maintenance-client.mjs";
import { stage } from "../workflows/outcome.mjs";

const look = process.argv.includes("--look");
const guideRun = process.argv.includes("--guide");
const MOST = Number(process.env.NEWS_PER_RUN || 4), DAY_LIMIT = Number(process.env.NEWS_PER_DAY || 24), DAY_GOAL = Number(process.env.NEWS_DAY_GOAL || 18), DAY_GUIDES = Number(process.env.NEWS_DAY_GUIDES || 4);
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

/** Reads one site. When its feed has moved, the site's own front page says where to. */
async function readSource(s) {
  try { return readFeed(s, await get(s.url)); }
  catch (error) {
    if (!/HTTP (404|410)/.test(error.message)) throw error;
    const home = new URL("/", s.url).href, moved = feedOnPage(await get(home), home);
    if (!moved || moved === s.url) throw error;
    const list = readFeed({ ...s, kind: undefined }, await get(moved));
    note(`- ${s.name}: the feed moved to ${moved} (${list.length} items)`);
    return list;
  }
}

async function withText(items, news = false) {
  const out = [];
  for (const i of items) {
    let text = i.text || "";
    try { const page = pageText(await get(i.url)); if (page.length > text.length && (!news || isAbout(page, i.title))) text = page; } catch { /* the feed's own summary is used */ }
    if (text.length > 200) out.push({ name: i.name, url: i.url.replace(/^http:/, "https:"), title: i.title, date: i.date, text, official: i.official });
  }
  return out;
}

// Kept between runs: drafts that passed every rule and only wait for the medical reader, and when a story was last held.
const MEMORY = ".cache/news-desk.json", DAY = 86_400_000;
let memory = { waiting: [], held: {} };
try { memory = { ...memory, ...JSON.parse(fs.readFileSync(MEMORY, "utf8")) }; } catch { /* the first run has none */ }
memory.waiting = memory.waiting.filter((w) => Date.now() - w.at < 3 * DAY);
memory.held = Object.fromEntries(Object.entries(memory.held).filter(([, at]) => Date.now() - at < DAY));
const remember = () => { fs.mkdirSync(".cache", { recursive: true }); fs.writeFileSync(MEMORY, JSON.stringify(memory)); };

async function publish(job, used) {
  const { sources } = job;
  let { report, problems } = job.report ? { report: job.report, problems: [] }
    : await maintenanceRequest("news-draft", { title: job.title, kind: job.kind, section: job.section, sources });
  // Missing parts are written on their own; anything else is corrected in the text.
  const short = (list) => list.some((p) => /words; at least|headed sections|"For medical students"/.test(p));
  let reworded = 0;
  const step = () => problems.some((p) => /^Too close/.test(p)) ? maintenanceRequest("news-reword", { report, sources, last: ++reworded > 1 })
    : short(problems) && report.body ? maintenanceRequest("news-grow", { kind: job.kind, report, sources })
    : maintenanceRequest("news-draft", { title: job.title, kind: job.kind, section: job.section, sources, ...(report.body ? { report, issues: problems } : {}) });
  const mend = async () => { for (let round = 0; problems.length && round < 5; round++) ({ report, problems } = await step()); };
  await mend();
  if (problems.length) throw new Error(`held: ${problems.join(" ")}`);
  job.report = report; job.ready = true;
  let review = await maintenanceRequest("news-check", { report, sources });
  job.ready = false;
  if (!review.important && !job.kind && (!relaxed || job.alone)) throw new Error("held: the reviewer judged it not significant enough");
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
const { reports: known = [] } = look && !process.env.GITHUB_ACTIONS ? {} : await maintenanceRequest("news-known").catch((e) => { if (look) return {}; throw e; });
const used = new Set(known.flatMap((k) => k.pictures || []));
let jobs = [], room = 1, relaxed = false, guidesLeft = 0;

/** The next health explainer whose official pages can be read. They fill quiet hours, so that a day does not depend on how much happened. */
const readPlan = (file) => JSON.parse(fs.readFileSync(new URL(file, import.meta.url), "utf8"));
const guideEvents = new Set([...readPlan("./health-guides.json"), ...readPlan("./guides.json")].map((g) => g.event));
const explainers = readPlan("./health-guides.json").filter((g) => !known.some((k) => k.event === g.event));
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
  const results = await Promise.all(SOURCES.map(async (s) => { try { return [s, await readSource(s)]; } catch (e) { return [s, [], String(e.message).slice(0, 60)]; } }));
  for (const [s, list, error] of results) { items.push(...list); if (!list.length) note(`- ${s.name}: ${error || "nothing readable"}`); }
  const working = results.filter(([, l]) => l.length).length;
  note(`Read ${items.length} items from ${working} of ${SOURCES.length} sites.`);
  if (working < 5) { console.error("Too few sites answered."); process.exit(1); }
  const { news: today, guides } = countDay(known, guideEvents);
  guidesLeft = Math.max(0, DAY_GUIDES - guides);
  // Behind the day's goal, smaller stories are taken too. They pass every other check. A guide is not news: it never stands in the way of a story on the same illness.
  const behind = today < DAY_GOAL;
  relaxed = behind;
  room = Math.max(0, Math.min(MOST, DAY_LIMIT - today));
  note(`${today} news reports and ${guides} guides in the last 24 hours, goal ${DAY_GOAL} news${behind ? ": taking smaller stories as well" : ""}.`);
  const lost = new Map();
  const dropped = (why, e) => lost.set(why, [...(lost.get(why) || []), e]);
  if (look) for (const [s, list] of results) if (list.length) note(`  ${s.id}: ${list.length} read, ${list.filter((i) => !i.time).length} without a date, ${list.filter((i) => Date.now() - i.time < 7 * DAY).length} from this week`);
  // Spare stories are kept ready, because some are held back by the checks.
  const events = pickEvents(items, { known: known.filter((k) => !guideEvents.has(k.event)), max: look ? 12 : room * 3, ...(behind ? { least: 14, days: 7 } : {}), dropped });
  note(`Left out: ${[...lost].map(([why, l]) => `${l.length} ${why}`).join(", ") || "none"}.`);
  if (look) for (const [why, l] of lost) for (const e of l.sort((a, b) => b.score - a.score).slice(0, 45)) note(`  x ${why} | ${e.score} | ${e.items.map((i) => i.source).join("+")} | ${new URL(e.items[0].url).hostname} | ${e.title.slice(0, 110)}`);
  for (const e of events) {
    note(`- ${e.score} ${e.event}: ${e.title} (${e.items.map((i) => i.name).join(", ")})`);
    if (look) continue;
    const sources = await withText(e.items.slice(0, 4), true);
    const lead = e.items[0], illness = lead.diseases[0] || "";
    const where = lead.counties[0] || lead.places[0] || (e.kenya ? "Kenya" : "");
    const alone = !e.items.some((i) => i.official) && new Set(e.items.map((i) => new URL(i.url).hostname.replace(/^www\./, ""))).size < 2;
    // a story is only as good as what could be read of it: a short summary makes a writer guess
    if (sources.reduce((n, s) => n + s.text.length, 0) < (alone ? 2500 : 1500)) { note(`- Too little to read for "${e.title.slice(0, 90)}"`); continue; }
    jobs.push({ title: e.title, event: e.event, alone, section: e.kenya ? "kenya" : AFRICA.test(`${e.title} ${e.items.map((i) => i.places.join(" ")).join(" ")}`) ? "africa" : "world", sources, topics: topicsFor(lead.diseases), pictures: [illness && `${illness} micrograph`, illness && `${illness} ${where}`, illness, `health workers ${where || "Africa"}`, `hospital ${where || "Africa"}`].filter(Boolean) });
  }
}

if (!look) {
  let published = 0, tried = 0;
  const about = (j) => j.event || j.title, isKnown = (j) => known.some((k) => k.event && k.event === j.event);
  const waiting = guideRun ? [] : memory.waiting.map((w) => w.job).filter((j) => !isKnown(j) && (j.kind !== "health" || guidesLeft > 0));
  if (waiting.length) note(`${waiting.length} finished drafts wait for the medical reader.`);
  const queue = [...waiting, ...jobs.filter((j) => !waiting.some((w) => about(w) === about(j)) && !memory.held[about(j)])];
  for (let i = explainers.length - 1; i >= 0; i--) if (memory.held[about(explainers[i])] || waiting.some((w) => about(w) === about(explainers[i]))) explainers.splice(i, 1);
  let readerBusy = 0;
  while (published < room && tried < 14 && readerBusy < 2) {
    let job = queue.shift();
    if (!job && !guideRun && relaxed && guidesLeft > 0) job = await nextExplainer();
    if (job?.kind === "health" && guidesLeft <= 0) continue;
    if (!job) break;
    tried++;
    try { const r = await publish(job, used); run.done(); if (r.saved) { published++; if (job.kind === "health") guidesLeft--; } readerBusy = 0; memory.waiting = memory.waiting.filter((w) => about(w.job) !== about(job)); note(r.saved ? `Published https://www.ompathstudy.com/news/${r.slug}` : `Skipped: ${r.skipped}`); }
    catch (error) {
      const kind = run.miss(error);
      note(`Not published, ${job.title}: ${String(error.message).slice(0, 200)} [${kind}]`);
      const saved = memory.waiting.find((w) => about(w.job) === about(job));
      memory.waiting = memory.waiting.filter((w) => w !== saved);
      if (kind === "held") memory.held[about(job)] = Date.now() - (/has 0 words/.test(error.message) ? DAY - 2 * 3_600_000 : 0); // an empty draft is tried again after two hours
      // nothing can be published while the reader is out of allowance, so no more is written for it to read
      if (job.ready && kind === "deferred") { readerBusy++; if (!guideRun) memory.waiting.push({ at: saved?.at || Date.now(), job }); }
    }
    remember();
  }
  if (readerBusy >= 2) note("The medical reader has no allowance left; the drafts are kept for the next run.");
  remember();
  run.finish();
}
