// Runs the nightly tidy-up through the site's own API: hides notes, question sets, decks and topics that teach nothing.
//   node scripts/content-sweep.mjs [--dry]
import fs from "node:fs";
import { maintenanceRequest } from "./topics/maintenance-client.mjs";
import { stage } from "./workflows/outcome.mjs";

const dryRun = process.argv.includes("--dry");
const MAX = 25; // more than this in one night means something else is wrong, so stop and let a person look
const outcome = stage("Weak page sweep");
const all = [];
let checked = 0;
try {
  sweep: for (const kind of ["articles", "mcq_sets", "flashcard_sets", "essays", "contributed_papers", "topic_pages"]) {
    let after = "";
    for (let i = 0; i < 80; i++) {
      const batch = await maintenanceRequest("content-sweep", { kind, after, dryRun, room: MAX - all.length });
      checked += batch.checked;
      for (const h of batch.hidden) { all.push({ kind, ...h }); console.log(`${dryRun ? "would hide" : "hidden"}: ${kind} | ${h.title} | ${h.reasons.join("; ")}`); }
      if (all.length >= MAX) { console.log("::warning title=Weak page sweep::The nightly limit was reached; the rest wait until tomorrow."); break sweep; }
      if (batch.done) break;
      after = batch.after;
    }
    outcome.done();
  }
} catch (error) {
  console.error(outcome.miss(error) + ": " + String(error?.message || error).slice(0, 240));
}
console.log(`${checked} pages checked, ${all.length} ${dryRun ? "would be hidden" : "hidden"}.`);
if (process.env.GITHUB_STEP_SUMMARY && all.length) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, "\nHidden tonight:\n" + all.map((h) => `- ${h.kind}: ${h.title} (${h.reasons.join("; ")})`).join("\n") + "\n");
outcome.finish();
