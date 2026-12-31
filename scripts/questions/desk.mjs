// The questions desk. Several times a day it picks the most looked-up health questions that have no answer yet, reads what MedlinePlus, the NHS and WHO say,
// and publishes our own answer after the same checks as the news. "--look" only lists what comes next.
import fs from "node:fs";
import { pageText } from "../news/pick.mjs";
import { findPictures } from "../news/pictures.mjs";
import { writeReport } from "../news/write.mjs";
import { maintenanceRequest } from "../topics/maintenance-client.mjs";
import { plainName } from "../topics/wanted.mjs";
import { stage } from "../workflows/outcome.mjs";
import { bestLabel, labelParts, labelUrl } from "../../src/health/medicines.js";
import { currentIllnesses, readLive, properName, readReviews, readSuggestions, subjectsNow } from "./live.mjs";
import { askedFor, inSentence, inTurns, questionKey, rankQuestions, readMedline, readTrends } from "./pick.mjs";

const look = process.argv.includes("--look");
const MOST = Number(process.env.QUESTIONS_PER_RUN || 3), DAY_LIMIT = Number(process.env.QUESTIONS_PER_DAY || 12), DAY = 86_400_000;
const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; HealthQuestions/1.0)" };
const note = (line) => { console.log(line); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n"); };
const json = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; } };
const get = async (url) => { const r = await fetch(url, { headers: HEADERS, redirect: "follow", signal: AbortSignal.timeout(20_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); };
const quiet = (promise, fallback) => promise.catch(() => fallback);

// Kept between runs: finished answers that wait for the medical reader, and questions that were held or have no source.
const MEMORY = ".cache/questions-desk.json";
const memory = { waiting: [], held: {}, ...json(MEMORY, {}) };
memory.waiting = memory.waiting.filter((w) => Date.now() - w.at < 5 * DAY);
memory.held = Object.fromEntries(Object.entries(memory.held).filter(([, until]) => Date.now() < until));
const remember = () => { fs.mkdirSync(".cache", { recursive: true }); fs.writeFileSync(MEMORY, JSON.stringify(memory)); };

const common = json("scripts/questions/common.json", []), topics = json("public/topics/index.json", []), views = json("src/data/topicDemand.json", { views: {} }).views;

/** How often each subject of the ready list was read on Wikipedia in the last 60 days. */
async function subjectViews() {
  const names = [...new Set(common.map((c) => c.wiki))], out = {};
  for (let i = 0; i < names.length; i += 50) {
    const part = names.slice(i, i + 50); let more = {};
    for (let page = 0; page < 8; page++) {
      const data = await quiet(get(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", redirects: "1", prop: "pageviews", pvipdays: "60", titles: part.join("|"), maxlag: "5", ...more })}`).then(JSON.parse), null);
      if (!data?.query) break;
      const next = new Map([...(data.query.normalized ?? []), ...(data.query.redirects ?? [])].map((x) => [x.from, x.to]));
      const by = new Map(Object.values(data.query.pages ?? {}).map((p) => [p.title, p]));
      for (const n of part) { let t = n; for (let k = 0; k < 4 && next.has(t); k++) t = next.get(t); const sum = Object.values(by.get(t)?.pageviews ?? {}).reduce((a, v) => a + (Number(v) || 0), 0); if (sum) out[n] = Math.max(out[n] ?? 0, sum); }
      if (!data.continue) break;
      more = data.continue; await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return out;
}

const topicsFor = (about) => { const w = plainName(about); return topics.filter((t) => [t.n, ...(t.a ?? [])].some((n) => plainName(n) === w)).concat(topics.filter((t) => w.length > 4 && ` ${plainName(t.n)} `.includes(` ${w} `))).map((t) => t.s).filter((s, i, a) => a.indexOf(s) === i).slice(0, 4); };

/** A medicine or a test has its own page at the NHS or MedlinePlus, and a medicine also has an official label. */
async function pagesFor(job) {
  const out = [], nameOf = (url) => (url.includes("nhs.uk") ? "NHS" : "MedlinePlus, US National Library of Medicine");
  for (const url of job.pages ?? []) {
    const html = await quiet(get(url), ""), main = pageText(html);
    // the NHS spreads a medicine over several short pages: what it is, who can take it, side effects, other medicines
    const more = url.includes("nhs.uk") ? [...new Set([...html.matchAll(/href="([^"#?]+)"/g)].map((m) => { try { return new URL(m[1], url).href; } catch { return ""; } }).filter((u) => u.startsWith(url) && u !== url))].filter((u) => /about|side-effects|who-can|other-medicines|common-questions/.test(u)).slice(0, 4) : [];
    const texts = [main, ...await Promise.all(more.map((u) => quiet(get(u).then(pageText), "")))].filter((t) => t.length > 150);
    if (texts.length) out.push({ name: nameOf(url), url, title: job.about, text: texts.map((t) => t.slice(0, Math.floor(5000 / texts.length))).join("\n"), official: true });
  }
  if (job.label) {
    const label = await quiet(get(labelUrl(job.label)).then((t) => bestLabel(JSON.parse(t), job.label)), null);
    if (label) out.push({ name: "US Food and Drug Administration, medicine label", url: `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${label.set_id}`, title: job.about, text: labelParts(label).map((p) => `${p.h}: ${p.t}`).join("\n"), official: true });
  }
  return out.reduce((n, s) => n + s.text.length, 0) > 1200 ? out : null;
}

/** What the public health services of two countries and WHO write about the subject. Null when MedlinePlus does not know it. */
async function sourcesFor(job) {
  if (job.pages || job.label) return pagesFor(job);
  const found = readMedline(await get(`https://wsearch.nlm.nih.gov/ws/query?${new URLSearchParams({ db: "healthTopics", term: job.source || job.about, retmax: "10" })}`), job.source || job.about);
  const extra = async () => {
    const [alert, reviews] = await Promise.all([job.alert ? quiet(get(job.alert).then(pageText), "") : "", job.group === "medics" ? readReviews(job.source || job.about) : []]);
    return [...(alert.length > 900 ? [{ name: "World Health Organization, outbreak news", url: job.alert, title: job.about, text: alert, official: true }] : []), ...reviews];
  };
  if (!found) { const only = await extra(); return only.some((s) => s.official) && only.reduce((n, s) => n + s.text.length, 0) > 2500 ? only : null; }
  const slugs = [...new Set([job.about, found.title, ...found.names].map((n) => plainName(n).replace(/ /g, "-")))].slice(0, 5), out = [{ name: "MedlinePlus, US National Library of Medicine", url: found.url, title: found.title, text: found.text.slice(0, 5000), official: true }];
  const first = async (name, urls, about) => { for (const url of urls) { const text = pageText(await quiet(get(url), "")); if (text.length > 900 && about.some((w) => plainName(text.slice(0, 1500)).includes(w))) { out.push({ name, url, title: job.about, text, official: true }); return; } } };
  const about = slugs.map((s) => s.replace(/-/g, " "));
  await Promise.all([
    first("NHS", slugs.flatMap((s) => [`https://www.nhs.uk/conditions/${s}/`, `https://www.nhs.uk/symptoms/${s}/`]), about),
    first("World Health Organization", slugs.slice(0, 3).map((s) => `https://www.who.int/news-room/fact-sheets/detail/${s}`), about),
  ]);
  out.push(...(await extra()).filter((s) => !out.some((o) => o.url === s.url)));
  return out.reduce((n, s) => n + s.text.length, 0) > 1500 ? out.slice(0, 5) : null;
}

const { questions: known = [], pictures: shown = [], news = [] } = look && !process.env.GITHUB_ACTIONS ? {} : await maintenanceRequest("news-questions");
const [live, wiki, asked, ...trends] = await Promise.all([
  readLive(),
  subjectViews(),
  look && !process.env.GITHUB_ACTIONS ? { searches: [] } : quiet(maintenanceRequest("demand"), { searches: [] }),
  ...["KE", "NG", "ZA", "GB", "US", "IN"].map((geo) => quiet(get(`https://trends.google.com/trending/rss?geo=${geo}`).then(readTrends), [])),
]);
// what is going on now, and how people word their questions about it
const byViews = topics.filter((t) => views[t.s]).sort((a, b) => views[b.s] - views[a.s]).map((t) => t.n);
const plainAsk = rankQuestions({ common, topics, views, wiki, known: [], held: {} }).map((x) => x.about);
const current = currentIllnesses({ ...live, headlines: news.filter((n) => Date.now() - n.time < 10 * DAY).map((n) => n.title), names: plainAsk });
const wanted = askedFor(asked.searches ?? [], [...plainAsk, ...topics.map((t) => t.n)]);
const suggested = await readSuggestions([...wanted, ...subjectsNow(current, [...new Set([...byViews.map(plainName).filter((n) => plainAsk.includes(n)), ...plainAsk])].slice(0, 220))], (n) => properName(inSentence(n)));
const list = inTurns(rankQuestions({ common, topics, views, wiki, searches: asked.searches ?? [], trends: trends.flat(), known, held: memory.held, current, suggested, wanted, nameOf: properName }));
note(`In the news now: ${[...current].sort((a, b) => b[1].weight - a[1].weight).slice(0, 10).map(([n]) => n).join(", ") || "nothing"}. Google suggested ${suggested.length} questions.`);
const today = known.filter((k) => Date.now() - k.time < DAY).length, room = Math.max(0, Math.min(MOST, DAY_LIMIT - today));
note(`${known.length} questions are answered, ${today} of them in the last 24 hours. ${list.length} are waiting. Reading figures for ${Object.keys(wiki).length} subjects; ${trends.flat().length} lines from Google's list of today.`);
for (const x of list.slice(0, look ? 60 : 8)) note(`- ${x.score} ${x.q}`);

if (!look) {
  const run = stage("Common health questions"), used = new Set(shown), hold = (job, days) => { memory.held[job.key] = Date.now() + days * DAY; };
  const queue = [...memory.waiting.map((w) => w.job).filter((j) => !known.some((k) => k.title === j.title)), ...list.map((x) => ({ ...x, title: x.q, key: questionKey(x.q), kind: "question", section: "question", ...(x.group === "medics" ? { audience: "medics" } : {}) })).filter((j) => !memory.waiting.some((w) => w.job.key === j.key))];
  let published = 0, tried = 0, busy = 0;
  for (const job of queue) {
    if (published >= room || tried >= 8 || busy >= 2) break;
    try {
      if (!job.sources) {
        job.sources = await sourcesFor(job);
        if (!job.sources) { hold(job, 45); note(`- No public health page about "${job.about}"`); continue; }
      }
      tried++;
      const report = await writeReport(job);
      const pictures = await findPictures([job.about, `${job.about} patient`, `${job.about} treatment`, "doctor talking with patient", "clinic consultation Africa", "nurse with patient", "health education", "blood pressure measurement", "pharmacy medicines", "community health worker"], used);
      if (!pictures.length) throw new Error("Picture search timeout: an answer is never published without a picture.");
      const r = await maintenanceRequest("news-save", { report, sources: job.sources, event: job.event, group: job.group, about: job.about, topics: topicsFor(job.about), pictures });
      run.done(); busy = 0;
      memory.waiting = memory.waiting.filter((w) => w.job.key !== job.key);
      if (r.saved) published++;
      note(r.saved ? `Published https://www.ompathstudy.com/questions/${r.slug}` : `Skipped: ${r.skipped}`);
    } catch (error) {
      const kind = run.miss(error), saved = memory.waiting.find((w) => w.job.key === job.key);
      note(`Not published, ${job.title}: ${String(error.message).slice(0, 220)} [${kind}]`);
      memory.waiting = memory.waiting.filter((w) => w !== saved);
      if (kind === "held") hold(job, 3);
      if (kind === "deferred") { busy++; if (job.ready) memory.waiting.push({ at: saved?.at || Date.now(), job }); }
    }
    remember();
  }
  remember();
  run.finish();
}
