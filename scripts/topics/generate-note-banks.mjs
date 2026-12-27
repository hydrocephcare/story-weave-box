import { maintenanceRequest } from "./maintenance-client.mjs";
import { stage } from "../workflows/outcome.mjs";

const mode = process.argv[2] === "flashcards" ? "flashcards" : "mcqs";
const count = Math.max(1, Math.min(4, Number(process.env[mode === "mcqs" ? "NOTE_MCQ_COUNT" : "NOTE_FLASHCARD_COUNT"] || 2)));
const task = mode === "mcqs" ? "note-mcqs" : "note-flashcards";
const outcome = stage(`Note ${mode}`);
for (let i = 0; i < count; i++) {
  try {
    const result = await maintenanceRequest(task);
    if (result.done) {
      console.log(`No more eligible ${mode} source notes remain.`);
      break;
    }
    if (!result.success) throw new Error(result.error || result.status || "generation did not complete");
    outcome.done();
    console.log(`[${i + 1}/${count}] ${result.title || mode}: ${result.questions ?? result.cards ?? result.status ?? "done"}`);
  } catch (error) {
    const kind = outcome.miss(error);
    console.error(`[${mode}] item ${i + 1} ${kind}: ${String(error?.message || error).slice(0, 240)}`);
    // a refused draft says nothing about the next note; a busy provider does
    if (kind !== "held") break;
  }
}
outcome.finish();
