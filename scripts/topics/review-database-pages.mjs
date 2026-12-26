import { isComprehensiveTopicPage } from "../../src/lib/topicQuality.js";
import { loadPublishedTopicPages } from "./corpus.mjs";
import { maintenanceRequest } from "./maintenance-client.mjs";
import { stage } from "../workflows/outcome.mjs";


const COUNT = Math.max(1, Math.min(40, Number(process.env.TOPIC_REVIEW_COUNT || process.argv[2] || 40)));
const PARALLEL = Math.max(1, Math.min(3, Number(process.env.TOPIC_REVIEW_PARALLEL || 2)));
const ready = (p) => isComprehensiveTopicPage(p);

const rows = await loadPublishedTopicPages();
const incomplete = rows.filter((row) => row.ai_review_status !== "passed" || !ready(row.content)).length;
const queue = rows.filter((row) => row.ai_review_status !== "passed" || !ready(row.content)).slice(0, COUNT);
console.log("Published topic pages: " + rows.length + "; reviewing " + queue.length + " legacy pages.");

const result = stage("Topic page review");
let next = 0;
async function worker() {
  while (true) {
    const i = next++; if (i >= queue.length) return;
    const row = queue[i];
    try {
      const saved = await maintenanceRequest("review-topic", { slug: row.slug });
      if (saved.status !== "reviewed" && saved.status !== "existing") throw new Error(saved.reason || saved.status || "review did not complete");
      result.done(); console.log("independently reviewed: " + row.name);
    } catch (error) {
      console.error(result.miss(error) + ": " + row.name + ": " + String(error?.message || error).slice(0, 180));
    }
  }
}
await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
console.log("Neon topic review: " + result.counts.done + " repaired; " + Math.max(0, incomplete - result.counts.done) + " incomplete pages remain in the queue.");
result.finish();
