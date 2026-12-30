import { maintenanceRequest } from "./maintenance-client.mjs";
import { stage } from "../workflows/outcome.mjs";

const mode = process.argv[2] === "flashcards" ? "flashcards" : "mcqs";
const count = Math.max(1, Math.min(12, Number(process.env[mode === "mcqs" ? "NOTE_MCQ_COUNT" : "NOTE_FLASHCARD_COUNT"] || 2)));
const task = mode === "mcqs" ? "note-mcqs" : "note-flashcards";
const outcome = stage(`Note ${mode}`);
// Only a note that really got questions or cards counts. One that needed nothing is passed over, and the next one is tried.
let made = 0, onlyTopUp = false;
for (let tries = 0; made < count && tries < count * 3; tries++) {
  try {
    const result = await maintenanceRequest(task, onlyTopUp ? { only: "topup" } : {});
    if (result.done) {
      console.log(`No more eligible ${mode} source notes remain.`);
      break;
    }
    if (!result.success) throw new Error(result.error || result.status || "generation did not complete");
    const size = result.questions ?? result.cards;
    if (!size) { console.log(`passed over ${result.title || "a set"}: ${result.status || "nothing to add"}`); continue; }
    made++; outcome.done();
    console.log(`[${made}/${count}] ${result.title || mode}: ${size}${result.added ? ` (${result.added} new)` : ""}`);
  } catch (error) {
    const kind = outcome.miss(error);
    console.error(`[${mode}] try ${tries + 1} ${kind}: ${String(error?.message || error).slice(0, 240)}`);
    // a refused draft says nothing about the next note; a busy provider does
    if (kind !== "held") break;
    // the same note would be offered again, so the rest of this run adds questions to existing sets
    if (mode === "mcqs") onlyTopUp = true; else break;
  }
}
outcome.finish();
