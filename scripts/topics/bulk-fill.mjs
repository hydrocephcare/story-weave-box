import { isComprehensiveTopicPage } from "../../src/lib/topicQuality.js";
// Groq drafts topic pages; Gemini independently reviews them before they are saved.
// Keys: GROQ_API_KEYS for generation and GEMINI_API_KEYS for independent review (local key files are never committed).
// Pages go to src/data/topicAi/<slug>.json and are folded into the static pages by build-topics.mjs.
//   node scripts/topics/bulk-fill.mjs [count] [--parallel=4]
import fs from "node:fs";
import path from "node:path";
import { generateReviewedTopicPage } from "../../supabase/functions/_shared/topicAi.js";
import { maintenanceRequest } from "./maintenance-client.mjs";
import { stage } from "../workflows/outcome.mjs";
import { REPORT_TOPICS } from "../../src/lib/reportTopics.js";
import { wantedTopics } from "./wanted.mjs";
import { subjectKey } from "../../src/lib/subjects.js";
import { coveredBy } from "../../src/health/covered.js";
import { readOutbreaks } from "../../src/health/outbreaks.js";

const DIR = "src/data/topicAi";
const COUNT = Number(process.argv.find((a) => /^\d+$/.test(a)) || 150);
const PAR = Number((process.argv.find((a) => a.startsWith("--parallel=")) || "--parallel=4").split("=")[1]);
const local = fs.existsSync(".gemini-keys.local") ? fs.readFileSync(".gemini-keys.local", "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean).join(",") : "";
const groq = fs.existsSync(".groq-keys.local") ? fs.readFileSync(".groq-keys.local", "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean).join(",") : "";
const env = { GEMINI_API_KEYS: [process.env.GEMINI_API_KEYS, local].filter(Boolean).join(","), GROQ_API_KEYS: [process.env.GROQ_API_KEYS, groq].filter(Boolean).join(",") };
const inGitHubActions = process.env.GITHUB_ACTIONS === "true";
if (!inGitHubActions && (!env.GEMINI_API_KEYS || !env.GROQ_API_KEYS)) throw new Error("Both GROQ_API_KEYS and GEMINI_API_KEYS are required for local generation; no pages were written.");
fs.mkdirSync(DIR, { recursive: true });

const index = JSON.parse(fs.readFileSync("public/topics/index.json", "utf8"));
// Order of work: what readers searched for, the subjects the public reads about, then short pages readers can already open, then new pages. In each group the most looked up come first.
let asked = {};
if (inGitHubActions) try { asked = await maintenanceRequest("demand"); } catch (e) { console.log("What readers looked up is not available now:", String(e?.message || e).slice(0, 120)); }
const world = fs.existsSync("src/data/topicDemand.json") ? JSON.parse(fs.readFileSync("src/data/topicDemand.json", "utf8")).views : {};
const { score, missing } = wantedTopics(index, asked, world);
const want = (t) => score.get(t.s) ?? 0;
const live = new Set();
// a symptom or a medicine that has its page on the health site is not written a second time, and neither is a subject we have under another spelling
const keys = new Set(index.flatMap((t) => [subjectKey(t.n), subjectKey(t.s.replace(/-/g, " "))]));
const spared = [];
const group = (t) => (want(t) >= 15 ? -1 : REPORT_TOPICS.has(t.s) ? 0 : live.has(t.s) ? 1 : 2);
const todo = index.filter((t) => {
  const file = path.join(DIR, `${t.s}.json`);
  const staticFile = path.join("public/topics", `${t.s}.json`);
  const staticPage = fs.existsSync(staticFile) ? JSON.parse(fs.readFileSync(staticFile, "utf8")) : {};
  const localPage = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
  if (localPage?.medical === false || staticPage?.ai?.medical === false) return false;
  if ((localPage ?? staticPage?.ai)?.sections?.length) live.add(t.s);
  if (isComprehensiveTopicPage(localPage) || isComprehensiveTopicPage(staticPage?.ai)) return false;
  if (!live.has(t.s) && coveredBy(t.n)) { spared.push(t.n); return false; }
  return true;
}).sort((a, b) => group(a) - group(b) || want(b) - want(a) || (b.d + b.q * 2 + b.i) - (a.d + a.q * 2 + a.i)).filter((t, i) => i < COUNT * 4);
// A topic that failed must not block the queue for good: each run starts at another place among the most wanted topics.
const turn = Number(process.env.GITHUB_RUN_NUMBER || 0) % 4;
const searched = todo.splice(0, todo.filter((t) => want(t) >= 15).length); // these are always first
todo.push(...todo.splice(0, turn * COUNT));
todo.unshift(...searched);
todo.length = Math.min(todo.length, COUNT);
// searches that found nothing get a page of their own, a few in each run, before everything else
const fresh = missing.filter((m) => { if (keys.has(subjectKey(m.name)) || coveredBy(m.name)) { spared.push(m.name); return false; } return true; }).filter((m) => !fs.existsSync(path.join("public/topics", `${m.slug}.json`)) && !fs.existsSync(path.join(DIR, `${m.slug}.json`))).slice(0, 5);
todo.unshift(...fresh.map((m) => ({ s: m.slug, n: m.name, asked: true })));
// An illness that WHO reports now must have its topic. When it is there already, the page itself shows the new reports, so no AI is spent on it.
const outbreaks = await readOutbreaks().catch((e) => { console.log("The WHO list is not available now:", String(e?.message || e).slice(0, 120)); return []; });
const unexplained = outbreaks.filter((o) => !o.known && o.name[0].length < 60 && !keys.has(subjectKey(o.name[0])) && !index.some((t) => o.name[0].toLowerCase().includes(t.n.toLowerCase()) && t.n.length > 6) && !todo.some((t) => subjectKey(t.n) === subjectKey(o.name[0]))).slice(0, 2);
todo.unshift(...unexplained.map((o) => ({ s: o.id, n: o.name[0], asked: true })));
if (outbreaks.length) console.log(`${outbreaks.length} outbreaks reported by WHO now, ${unexplained.length} without a topic${unexplained.length ? `: ${unexplained.map((o) => o.name[0]).join(", ")}` : ""}`);
if (spared.length) console.log(`Already covered by another page, so not written again (${spared.length}):`, spared.slice(0, 30).join(", "));
if (fresh.length) console.log("Searched for and not on the site yet:", fresh.map((m) => m.name).join(", "));
console.log(`${todo.length} new or thin/unverified topics to write, ${PAR} at a time`);
const contextOf = (t, p = {}) => [t.lead?.t, ...(t.sec ?? []).flatMap((s) => [s.h, ...s.b]), ...(t.snip ?? []).map((s) => s.t), p.summary, ...(p.sections ?? []).flatMap((s) => [s.h, ...(s.b ?? [])]), ...(p.exam ?? [])].filter(Boolean).join("\n").slice(0, 5000);

const outcome = stage("New topic pages");
// A free AI key is often busy for a minute only. The whole queue pauses then, and stops only when the pauses do not help or the site's own daily cap is reached.
let pauses = 0, resumeAt = 0, crowded = 0;
const PAUSES = Number(process.env.TOPIC_PAUSES || 12);
const waitTurn = async () => { while (Date.now() < resumeAt) await new Promise((r) => setTimeout(r, 1000)); };
let done = 0, skipped = 0, failed = 0, next = 0, stopQueue = false;
async function worker() {
  while (next < todo.length) {
    const it = todo[next++];
    try {
      const t = it.asked ? { n: it.n, c: "Medicine" } : JSON.parse(fs.readFileSync(path.join("public/topics", `${it.s}.json`), "utf8"));
      const existing = fs.existsSync(path.join(DIR, `${it.s}.json`)) ? JSON.parse(fs.readFileSync(path.join(DIR, `${it.s}.json`), "utf8")) : {};
      let page = null;
      let lastError = "AI provider returned no page";
      for (let attempt = 0; attempt < 3 && !page; attempt++) {
        await waitTurn();
        if (stopQueue) break;
        try {
          if (inGitHubActions) {
            const generated = await maintenanceRequest("generate-publish", { slug: it.s, name: t.n, category: t.c, context: contextOf(t, existing) });
            if (!generated?.ok || !generated.page) throw new Error("Cloudflare generation/publication refused: " + String(generated?.reason || "no reviewed page"));
            page = generated.page; pauses = 0;
          } else {
            page = (await generateReviewedTopicPage({ name: t.n, category: t.c, context: contextOf(t, existing) }, { env })).page;
          }
          if (!page) lastError = "AI provider returned no reviewed page";
        } catch (e) {
          lastError = e instanceof Error ? e.message : String(e);
          // Our own server answers with a web page when it is overloaded or being renewed. All three writers wait half a minute; the topic keeps its three tries.
          if (/HTTP 5\d\d \[\s*<(!DOCTYPE|html)/i.test(lastError) && crowded < 40) { crowded++; if (Date.now() >= resumeAt) { resumeAt = Date.now() + 30_000; console.log(`The site is busy, waiting 30 seconds (${crowded} of 40)`); } attempt--; continue; }
          // Someone else is writing this page. Asking again at once cannot help: go to the next topic.
          if (/already_generating|same_subject_as/.test(lastError)) break;
          if (/AI_BUSY|\b429\b|provider_unavailable|No working Groq or Gemini provider|Both AI providers are unavailable|daily_cap/i.test(lastError)) {
            if (!/daily_cap/i.test(lastError) && pauses < PAUSES) {
              if (Date.now() >= resumeAt) { pauses++; resumeAt = Date.now() + 70_000; console.log(`AI busy, pause ${pauses} of ${PAUSES}: ${lastError.slice(0, 200)}`); }
              attempt--; continue;
            }
            console.log(lastError.slice(0, 300));
            stopQueue = true;
            next = todo.length;
            console.log("AI provider rate limit or Neon daily publishing cap reached; stopping the remaining queue.");
            break;
          }
          console.warn(`[topic-generation] ${t.n}, attempt ${attempt + 1}/3: ${lastError.slice(0, 300)}`);
          await new Promise((r) => setTimeout(r, 8000 * (attempt + 1)));
        }
      }
      if (!page) {
        const kind = outcome.miss(lastError);
        if (stopQueue) break;
        failed++; console.log(kind, t.n, "-", lastError.slice(0, 300)); continue;
      }
      if (!page.medical) { skipped++; console.log("not medical", t.n); continue; }
      if (!inGitHubActions) console.log("local generation only; Neon publication is reserved for the authenticated GitHub workflow");
      fs.writeFileSync(path.join(DIR, `${it.s}.json`), JSON.stringify({ ...page, reviewed: false }, null, 1) + "\n");
      done++; outcome.done();
      if (done % 10 === 0) console.log(`done ${done}/${todo.length} (skipped ${skipped}, failed ${failed})`);
    } catch (e) { failed++; console.log("error", it.s, e.message); outcome.miss(e); }
  }
}
await Promise.all(Array.from({ length: PAR }, worker));
console.log(`finished: ${done} written, ${skipped} not medical, ${failed} failed${stopQueue ? " (AI provider rate limit or daily Neon publish cap reached)" : ""}`);
outcome.finish();
