import { maintenanceRequest } from "./maintenance-client.mjs";
import { stage } from "../workflows/outcome.mjs";

const count = Math.max(1, Math.min(20, Number(process.env.YEAR_UNITS || 4)));
const outcome = stage("Year 5 and 6 unit guides");
let created = 0;
let skipped = 0;

for (let i = 0; i < count; i++) {
  let result;
  try {
    result = await maintenanceRequest("year-unit-note");
    if (!result.done && !result.success) throw new Error(result.error || result.reason || "A senior-year unit guide was not published.");
  } catch (error) {
    console.error("[year-unit-notes] " + outcome.miss(error) + ": " + String(error?.message || error).slice(0, 240));
    break;
  }
  if (result.done) {
    console.log("[year-unit-notes] all eligible Year 5 and Year 6 units already have a published guide");
    break;
  }
  if (result.existing) {
    skipped++;
    console.log("[year-unit-notes] already covered: " + result.title);
  } else {
    created++; outcome.done();
    console.log("[year-unit-notes] Year " + result.year + ": published " + result.title + " (" + result.slug + "), independently reviewed by " + result.reviewModel);
  }
}

console.log("[year-unit-notes] created=" + created + " skipped=" + skipped);
outcome.finish();
