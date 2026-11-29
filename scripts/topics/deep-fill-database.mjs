import { loadPublishedTopicPages } from "./corpus.mjs";
import { maintenanceRequest } from "./maintenance-client.mjs";


const COUNT = Math.max(1, Math.min(40, Number(process.env.TOPIC_DEEP_DB_COUNT || process.argv[2] || 40)));
const PARALLEL = Math.max(1, Math.min(3, Number(process.env.TOPIC_DEEP_DB_PARALLEL || 2)));
const ready = (deep) => Boolean(deep?.checked) && (deep?.sections?.length || 0) >= 7
  && (deep?.vivas?.length || 0) >= 12 && (deep?.mcqs?.length || 0) >= 6
  && (deep?.cases?.length || 0) >= 2 && (deep?.facts?.length || 0) >= 6
  && (deep?.mistakes?.length || 0) >= 5 && (deep?.exam?.length || 0) >= 12;

const rows = await loadPublishedTopicPages();
const queue = rows.filter((row) => !ready(row.content?.deep)).slice(0, COUNT);
console.log("Published topics: " + rows.length + "; generating deep exam notes for " + queue.length + ".");

let next = 0, savedCount = 0, failed = 0, providerDown = false;
async function worker() {
  while (!providerDown) {
    const i = next++; if (i >= queue.length) return;
    const row = queue[i];
    try {
      const result = await maintenanceRequest("deep-topic", { slug: row.slug });
      if (result.status !== "deep_saved" && result.status !== "existing") throw new Error(result.reason || result.status || "deep-note generation did not complete");
      savedCount++; console.log("deep notes saved and independently checked: " + row.name);
    } catch (error) {
      failed++;
      const message = String(error?.message || error);
      console.error("left in queue for retry: " + row.name + ": " + message.slice(0, 180));
      if (/provider_unavailable|AI provider is temporarily unavailable/i.test(message)) {
        providerDown = true;
        next = queue.length;
        console.error("AI provider unavailable; stopping deep-note generation safely.");
      }
    }
  }
}
await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
console.log("Neon deep-note queue: " + savedCount + " saved; " + failed + " held; " + (rows.length - savedCount) + " still pending.");
if (failed) process.exitCode = 1;
