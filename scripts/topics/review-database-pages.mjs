import { loadPublishedTopicPages } from "./corpus.mjs";
import { maintenanceRequest } from "./maintenance-client.mjs";


const COUNT = Math.max(1, Math.min(40, Number(process.env.TOPIC_REVIEW_COUNT || process.argv[2] || 40)));
const PARALLEL = Math.max(1, Math.min(3, Number(process.env.TOPIC_REVIEW_PARALLEL || 2)));
const ready = (p) => Boolean(p?.aiReview?.status === "passed") && String(p?.summary || "").length >= 100
  && (p?.sections?.length || 0) >= 9 && (p?.exam?.length || 0) >= 8 && (p?.faq?.length || 0) >= 3
  && JSON.stringify(p).split(/\s+/).length >= 700;

const rows = await loadPublishedTopicPages();
const queue = rows.filter((row) => row.ai_review_status !== "passed" || !ready(row.content)).slice(0, COUNT);
console.log("Published topic pages: " + rows.length + "; reviewing " + queue.length + " legacy pages.");

let next = 0, passed = 0, failed = 0, providerDown = false;
async function worker() {
  while (!providerDown) {
    const i = next++; if (i >= queue.length) return;
    const row = queue[i];
    try {
      const saved = await maintenanceRequest("review-topic", { slug: row.slug });
      if (saved.status !== "reviewed" && saved.status !== "existing") throw new Error(saved.reason || saved.status || "review did not complete");
      passed++; console.log("independently reviewed: " + row.name);
    } catch (error) {
      failed++;
      const message = String(error?.message || error);
      console.error("held for retry: " + row.name + ": " + message.slice(0, 180));
      if (/provider_unavailable|AI provider is temporarily unavailable/i.test(message)) {
        providerDown = true;
        next = queue.length;
        console.error("AI provider unavailable; stopping the legacy review queue safely.");
      }
    }
  }
}
await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
console.log("Neon topic review: " + passed + " passed; " + failed + " held; " + (rows.length - passed) + " remain pending.");
if (failed) process.exitCode = 1;
