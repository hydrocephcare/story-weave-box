// Makes cover illustrations for published topics that have no picture of their own. It uses what is left of the free daily
// picture allowance just before it starts again at 00:00 UTC (3 am in Kenya), so nothing is taken from students in the day.
// usage: node scripts/pictures/covers.mjs [--count=20] [--now]   (runs in GitHub Actions, on main)
import fs from "node:fs";
import sharp from "sharp";

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const COUNT = Math.min(40, Number(arg("count", 20)) || 20);
const NOW = process.argv.includes("--now");
const AI_URL = "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai";
const PUBLIC_KEY = "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP"; // the site's public address key, not a secret
const REGISTER = "public/pictures/topic.json";
const REFUSED = "scripts/pictures/covers-refused.json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; } };
export const shard = (k) => { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 16).toString(16); };
export const nameOf = (slug) => { const t = slug.replace(/-/g, " "); return t[0].toUpperCase() + t.slice(1); };

async function identity() {
  const url = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  url.searchParams.set("audience", "ompathstudy-topic-maintenance");
  const r = await fetch(url, { headers: { Authorization: `Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
  return (await r.json()).value;
}

if (!NOW) {
  // timed runs start early or hours late: wait if the hour is near, leave it if it has passed
  const minutes = new Date().getUTCHours() * 60 + new Date().getUTCMinutes();
  const wait = 23 * 60 - minutes;
  if (wait > 100 || wait < -50) { console.log("Not the last hour of the day: nothing is spent now."); process.exit(0); }
  if (wait > 0) { console.log(`Waiting ${wait} minutes for the last hour of the day.`); await sleep(wait * 60_000 + 20_000); }
}

const register = readJson(REGISTER, {});
const refused = readJson(REFUSED, {});
const map = await (await fetch("https://www.ompathstudy.com/topics-sitemap.xml")).text();
const slugs = [...new Set([...map.matchAll(/\/topic\/([a-z0-9-]+)<\/loc>/g)].map((m) => m[1]))];
const todo = slugs.filter((s) => !register[s]?.length && (refused[s] ?? 0) < 2);
console.log(`${slugs.length} topics, ${todo.length} without a picture; making up to ${COUNT}.`);
fs.mkdirSync("public/pictures/made", { recursive: true });

let made = 0, tried = 0;
for (const slug of todo) {
  if (made >= COUNT || tried >= COUNT * 2) break;
  tried++;
  let answer;
  try {
    const r = await fetch(AI_URL, { method: "POST", headers: { "Content-Type": "application/json", apikey: PUBLIC_KEY, "x-github-oidc": await identity() }, body: JSON.stringify({ task: "topic_cover", name: nameOf(slug) }), signal: AbortSignal.timeout(130_000) });
    answer = await r.json();
    if (r.status === 401 || r.status === 403) throw new Error(`not signed in (${r.status})`);
  } catch (error) { console.log(`${slug}: ${String(error).slice(0, 100)}`); if (/not signed in/.test(String(error))) process.exit(1); continue; }
  if (answer.status === "resting") { console.log("The allowance is used up; the rest waits for tomorrow."); break; }
  if (answer.status !== "made") { refused[slug] = (refused[slug] ?? 0) + 1; console.log(`${slug}: not used, ${answer.reason ?? answer.error}`); continue; }
  await sharp(Buffer.from(answer.image, "base64")).resize(960, 720, { fit: "cover" }).jpeg({ quality: 70, mozjpeg: true }).toFile(`public/pictures/made/${slug}.jpg`);
  register[slug] = [`a:${slug}.jpg`];
  const file = `public/pictures/credits/topic-${shard(slug)}.json`;
  const credits = readJson(file, {});
  credits[slug] = [["OmpathStudy", "illustration made with AI", nameOf(slug)]];
  fs.writeFileSync(file, JSON.stringify(credits));
  made++;
  console.log(`${slug}: made (${answer.scene})`);
}
fs.writeFileSync(REGISTER, JSON.stringify(register));
fs.writeFileSync(REFUSED, JSON.stringify(refused, null, 1) + "\n");
console.log(`Made ${made} of ${tried} tried.`);
