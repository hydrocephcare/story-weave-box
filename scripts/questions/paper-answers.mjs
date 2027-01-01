// Finishes the model answers of past papers on courses.ompathstudy.com. It stops when every question has one, when its time is up, or when the AI has nothing left for today.
import fs from "node:fs";
import { maintenanceRequest } from "../topics/maintenance-client.mjs";

const stopAt = Date.now() + Number(process.env.PAPER_MINUTES || 12) * 60_000;
let saved = 0, left = null, empty = 0;
while (Date.now() < stopAt && empty < 3) {
  try { const r = await maintenanceRequest("paper-answers"); saved += r.saved; left = r.left; if (!r.asked || !r.left) break; empty = r.saved ? 0 : empty + 1; }
  catch (e) { empty++; console.warn(`Not written now: ${String(e.message).slice(0, 200)}`); await new Promise((r) => setTimeout(r, 15_000)); }
}
const line = `Past papers: ${saved} model answers written${left === null ? "" : `, ${left} questions still wait`}.`;
console.log(line); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n");
