import { maintenanceRequest } from "./maintenance-client.mjs";

const count = Math.max(1, Math.min(20, Number(process.env.YEAR_UNITS || 4)));
let created = 0;
let skipped = 0;

for (let i = 0; i < count; i++) {
  const result = await maintenanceRequest("year-unit-note");
  if (result.done) {
    console.log("[year-unit-notes] all eligible Year 1–6 units already have a published study guide");
    break;
  }
  if (!result.success) throw new Error(result.error || "An academic-year unit study guide was not published.");
  if (result.existing) {
    skipped++;
    console.log("[year-unit-notes] already covered: " + result.title);
  } else {
    created++;
    console.log("[year-unit-notes] Year " + result.year + ": published " + result.title + " (" + result.slug + "), independently reviewed by " + result.reviewModel);
  }
}

console.log("[year-unit-notes] created=" + created + " skipped=" + skipped);
