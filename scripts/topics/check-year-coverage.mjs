import { maintenanceRequest } from "./maintenance-client.mjs";

const result = await maintenanceRequest("year-coverage");
if (!result.success || !Array.isArray(result.years)) throw new Error("The academic-year coverage report could not be loaded.");
console.log("Published content coverage by academic year:");
for (const year of result.years) {
  const total = Number(year.articles || 0) + Number(year.mcqs || 0) + Number(year.flashcards || 0) + Number(year.exams || 0);
  console.log(`Year ${year.year_number}: articles=${year.articles}, MCQs=${year.mcqs}, flashcards=${year.flashcards}, exams=${year.exams}`);
  if (Number(year.articles || 0) === 0 || Number(year.mcqs || 0) === 0 || Number(year.flashcards || 0) === 0 || total === 0) {
    console.log(`::warning::Year ${year.year_number} still has a content gap. It remains in the repair queue; this is not a workflow infrastructure failure.`);
  }
}
console.log("Coverage audit completed. Remaining academic-year gaps are reported for subsequent repair passes.");
