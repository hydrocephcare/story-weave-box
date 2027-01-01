// Repairs questions that can be guessed from the length of the answer: first the question banks, then the topic pages. It stops when its time is up
// or when the AI has nothing left for today, and goes on from there the next day. "--look" only counts them.
import fs from "node:fs";
import path from "node:path";
import { standsOut } from "../../supabase/functions/_shared/fairMcq.js";
import { maintenanceRequest } from "../topics/maintenance-client.mjs";
import { FILE, fairKey, readFair, withFair } from "./fair-topics.mjs";

const look = process.argv.includes("--look"), MINUTES = Number(process.env.FAIR_MINUTES || 45), LANES = Number(process.env.FAIR_LANES || 3), stopAt = Date.now() + MINUTES * 60_000;
const note = (line) => { console.log(line); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n"); };
const DIR = "public/topics", SIZE = 8;
let busy = 0, asked = 0, fixed = 0, refused = 0;
const over = () => Date.now() > stopAt || busy >= 6;
const pieces = (list) => Array.from({ length: Math.ceil(list.length / SIZE) }, (_, i) => list.slice(i * SIZE, i * SIZE + SIZE));
async function repair(items, subject) {
  asked += items.length;
  try { const { items: out } = await maintenanceRequest("fair-write", { items, subject }); const good = out.filter(Boolean); busy = 0; fixed += good.length; refused += items.length - good.length; return good; }
  catch (e) { busy++; console.warn(`Not repaired now: ${String(e.message).slice(0, 200)}`); await new Promise((r) => setTimeout(r, 15_000)); return []; }
}
async function lanes(jobs) { let n = 0; await Promise.all(Array.from({ length: LANES }, async () => { while (n < jobs.length && !over()) await jobs[n++](); })); }

// 1. question banks
let after = "", banks = 0, inBanks = 0; const list = [];
for (;;) { const { sets } = await maintenanceRequest("fair-sets", { after }); for (const s of sets) if (s.questions.length) { list.push(s); banks++; inBanks += s.questions.length; } if (sets.length < 40) break; after = sets.at(-1).id; }
note(`Question banks: ${inBanks} questions in ${banks} banks can be guessed from the length of the answer.`);
// 2. topic pages
const fair = readFair(), topics = [];
for (const f of fs.readdirSync(DIR)) {
  if (!f.endsWith(".json") || f === "index.json" || f === "aliases.json") continue;
  const t = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")), bad = withFair(t.ai?.mcqs, fair).filter((q) => standsOut(q.o, q.a));
  if (bad.length) topics.push({ slug: t.s, name: t.n, bad });
}
note(`Topic pages: ${topics.reduce((n, t) => n + t.bad.length, 0)} questions on ${topics.length} pages wait for better options. They are not shown until then.`);
if (look) process.exit(0);

const day = Math.floor(Date.now() / 86_400_000);
const turn = (a) => a.length ? [...a.slice(day * 37 % a.length), ...a.slice(0, day * 37 % a.length)] : a; // a bank that the AI cannot repair does not hold up the rest
const bankJobs = turn(list).map((s) => async () => {
  const good = []; for (const p of pieces(s.questions)) { if (over()) break; good.push(...await repair(p, `${s.title} (${s.category ?? ""})`)); }
  if (good.length) await maintenanceRequest("fair-save-set", { id: s.id, fixes: good }).catch((e) => console.warn(`Not saved, ${s.title}: ${e.message}`));
});
const save = () => fs.writeFileSync(FILE, `${JSON.stringify(fair, null, 0).replace(/\],"/g, '],\n"')}\n`);
const topicJobs = turn(topics).map((t) => async () => {
  const good = await repair(t.bad.slice(0, 10).map((q) => ({ question: q.q, options: q.o, correct_answer: q.a, explanation: q.e })), t.name);
  if (!good.length) return;
  for (const g of good) { const q = t.bad.find((x) => x.q === g.question); if (q) fair[fairKey(q)] = g.options; }
  const file = path.join(DIR, `${t.slug}.json`), page = JSON.parse(fs.readFileSync(file, "utf8")); page.ai.mcqs = withFair(page.ai.mcqs, fair); fs.writeFileSync(file, JSON.stringify(page)); save();
  await maintenanceRequest("fair-save-topic", { slug: t.slug, fixes: good }).catch((e) => console.warn(`Not saved, ${t.slug}: ${e.message}`));
});
// one of each in turn, so that both move every day
const jobs = []; for (let i = 0; i < Math.max(bankJobs.length, topicJobs.length); i++) { if (bankJobs[i]) jobs.push(bankJobs[i]); if (topicJobs[i]) jobs.push(topicJobs[i]); }
await lanes(jobs);
note(`Read ${asked}, repaired ${fixed}, left for another day ${refused}.${busy >= 6 ? " The AI has nothing left for now." : ""}`);
