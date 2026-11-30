// Merge committed Groq/Gemini topic pages into the static topic corpus without querying Supabase.
// This runs during Cloudflare Pages builds, where the daily GitHub workflow has already committed the corpus.
import fs from "node:fs";
import path from "node:path";

const DIR = "public/topics";
const AI_DIR = "src/data/topicAi";
const indexFile = path.join(DIR, "index.json");
if (!fs.existsSync(indexFile)) throw new Error("The committed public/topics/index.json is missing.");
const index = JSON.parse(fs.readFileSync(indexFile, "utf8"));
// Premium deep notes are fetched through the entitlement-aware Neon RPC, never
// embedded in static public topic JSON (including the local AI source files).
const publicRevision = (p) => {
  if (!p || typeof p !== "object" || Array.isArray(p)) return p;
  const revision = { ...p };
  delete revision.deep;
  return revision;
};
const ready = (p) => {
  const revision = publicRevision(p);
  return Boolean(revision?.medical !== false && revision?.aiReview?.status === "passed" && String(revision?.summary || "").length >= 100 &&
    (revision?.sections?.length || 0) >= 9 && (revision?.exam?.length || 0) >= 8 && (revision?.faq?.length || 0) >= 3 && JSON.stringify(revision).split(/\s+/).length >= 700);
};
let merged = 0, indexable = 0;
for (const item of index) {
  const file = path.join(DIR, item.s + ".json");
  if (!fs.existsSync(file)) continue;
  const page = JSON.parse(fs.readFileSync(file, "utf8"));
  const aiFile = path.join(AI_DIR, item.s + ".json");
  const local = fs.existsSync(aiFile) ? JSON.parse(fs.readFileSync(aiFile, "utf8")) : null;
  const candidates = [local, page.ai].filter(Boolean).map(publicRevision)
    .sort((a, b) => Number(ready(b)) - Number(ready(a)) || JSON.stringify(b).length - JSON.stringify(a).length);
  if (candidates.length) page.ai = candidates[0]; else delete page.ai;
  const ok = ready(page.ai);
  item.ai = ok ? 1 : 0;
  if (ok) indexable++;
  if (local && page.ai === local) merged++;
  fs.writeFileSync(file, JSON.stringify(page));
}
// Sweep every JSON file as a final defence, including any legacy file that
// is not currently present in the index.
let strippedLegacy = 0;
for (const filename of fs.readdirSync(DIR).filter((name) => name.endsWith(".json") && name !== "index.json" && name !== "aliases.json")) {
  const file = path.join(DIR, filename);
  const page = JSON.parse(fs.readFileSync(file, "utf8"));
  if (page.ai?.deep) {
    page.ai = publicRevision(page.ai);
    fs.writeFileSync(file, JSON.stringify(page));
    strippedLegacy++;
  }
}
fs.writeFileSync(indexFile, JSON.stringify(index));
console.log("Merged " + merged + " local AI topic pages; " + indexable + " meet the verified comprehensive indexing standard; stripped premium payloads from " + strippedLegacy + " legacy files.");
