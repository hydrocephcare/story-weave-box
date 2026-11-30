import { readFileSync } from "node:fs";
import { maintenanceRequest } from "./maintenance-client.mjs";

const parseIds = (value) => String(value || "").split(",").map((id) => id.trim()).filter(Boolean);
let request = {};
const requestFile = String(process.env.MCQ_BATCH_REQUEST_FILE || "").trim();
if (requestFile) {
  try { request = JSON.parse(readFileSync(requestFile, "utf8")); }
  catch (error) { throw new Error(`Could not read MCQ batch request file: ${error instanceof Error ? error.message : error}`); }
}
const setIds = [...new Set([...parseIds(process.env.MCQ_SET_IDS || process.env.MCQ_SET_ID), ...(Array.isArray(request.set_ids) ? request.set_ids : [])].map(String))];
const articleIds = [...new Set([...parseIds(process.env.ARTICLE_IDS || process.env.ARTICLE_ID), ...(Array.isArray(request.article_ids) ? request.article_ids : [])].map(String))];
const allIds = [...setIds, ...articleIds];

if (!allIds.length || allIds.length > 20 || allIds.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) {
  throw new Error("Supply 1–20 valid UUIDs through the workflow inputs or MCQ batch request file.");
}

const completed = [];
const failed = [];
for (const [kind, ids] of [["existing-bank", setIds], ["source-article", articleIds]]) {
  for (const id of ids) {
    try {
      const payload = kind === "existing-bank" ? { set_id: id } : { article_id: id };
      const result = await maintenanceRequest("note-mcqs", payload);
      if (!result.success) throw new Error(result.error || result.status || "MCQ task did not complete.");
      completed.push({ kind, id, title: result.title || null, questions: result.questions ?? null, status: result.status || "complete" });
      console.log(JSON.stringify({ event: "mcq-complete", kind, id, title: result.title || null, questions: result.questions ?? null }));
    } catch (error) {
      const message = String(error instanceof Error ? error.message : error).slice(0, 400);
      failed.push({ kind, id, error: message });
      console.error(JSON.stringify({ event: "mcq-failed", kind, id, error: message }));
    }
  }
}

console.log(JSON.stringify({ completed, failed }));
if (failed.length) process.exitCode = 1;
