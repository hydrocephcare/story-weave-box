// Daily Friend Zone games generated and independently checked by the Neon/Cloudflare AI backend.
// No Supabase REST access or GitHub-held model keys are used by this workflow.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { maintenanceRequest } from "../topics/maintenance-client.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "public/data/zone-daily.json");
const today = new Date().toISOString().slice(0, 10);
const seed = [...today].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
let state = seed;
const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296);
const shuffle = (items) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const { topics = [] } = await maintenanceRequest("zone-topics");
const pool = shuffle(topics);
if (pool.length < 6) throw new Error("Not enough published learning topics in Neon to generate all six daily games.");
for (const year of [1, 2, 3, 4, 5, 6]) {
  if (!pool.some((topic) => topic.year === year)) throw new Error("Year " + year + " has no source topics for the day.");
}

const plan = [["quiz", 1], ["quiz", 2], ["case", 3], ["case", 4], ["drug", 5], ["drug", 6]];
const labels = { quiz: "Quiz", case: "Case Showdown", drug: "Drug Duel" };
const games = [];
const attempted = new Set();

const usedTopics = new Set();
for (const [kind, targetYear] of plan) {
  const candidates = pool.filter((item) => item.year === targetYear && !usedTopics.has(item.name.toLowerCase()))
    .sort((a, b) => {
      const score = (item) => Math.abs(item.year - targetYear);
      return score(a) - score(b);
    });
  let written = false;
  for (const topic of candidates.slice(0, 4)) {
    console.log(`${labels[kind]}: ${topic.name} (Year ${topic.year})`);
    try {
      const result = await maintenanceRequest("zone-write", { kind, topic });
      if (!result.validated || !Array.isArray(result.questions) || result.questions.length < 5) {
        console.warn("  independent medical review did not pass; trying another source topic");
        usedTopics.add(topic.name.toLowerCase());
        continue;
      }
      games.push({
        id: `${today}-${games.length + 1}`,
        title: kind === "quiz" ? `${topic.name}: quick quiz` : kind === "case" ? `${topic.name}: case showdown` : `${topic.name}: drug duel`,
        game: kind,
        topic: topic.name,
        year: topic.year,
        blurb: `${labels[kind]} for Year ${topic.year} and above, reviewed before release.`,
        questions: result.questions,
      });
      usedTopics.add(topic.name.toLowerCase());
      written = true;
      break;
    } catch (error) {
      usedTopics.add(topic.name.toLowerCase());
      console.warn(`  ${topic.name} did not produce a valid ${kind} set: ${String(error?.message || error).slice(0, 180)}`);
    }
  }
  if (!written) console.warn(`  No validated ${kind} set found for target Year ${targetYear}; continuing to the next game.`);
}

if (games.length !== plan.length) throw new Error("Not all six academic years received a medically validated game; the previous file has been preserved.");
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ date: today, games }, null, 1) + "\n");
console.log(`Wrote ${games.length} validated games to public/data/zone-daily.json`);
