import { maintenanceRequest } from "./maintenance-client.mjs";

const result = await maintenanceRequest("year-coverage");
if (!result.success || !Array.isArray(result.years)) throw new Error("The academic-year coverage report could not be loaded.");
console.log("Published content coverage by academic year:");
for (const year of result.years) {
  const total = Number(year.articles || 0) + Number(year.mcqs || 0) + Number(year.flashcards || 0) + Number(year.exams || 0);
  console.log(`Year ${year.year_number}: articles=${year.articles}, MCQs=${year.mcqs}, flashcards=${year.flashcards}, exams=${year.exams}`);
  if (Number(year.articles || 0) === 0 || Number(year.mcqs || 0) === 0 || Number(year.flashcards || 0) === 0 || total === 0) {
    throw new Error(`Year ${year.year_number} is missing a published article, MCQ bank, or flashcard deck. The daily pipeline must not report full coverage.`);
  }
}
console.log("All six academic years have published articles, MCQ banks and flashcard decks.");
