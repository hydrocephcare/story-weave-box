import { getCategoryDisplayName, getYearFromCategory } from "@/lib/store";
import { canonicalUnit } from "@/lib/examMeta";

export type CategoryCount = { name: string; articles: number; flashcards: number; mcqs: number };
export type UnitGroup = { key: string; name: string; /** the category with the most in it: what links should point at */ category: string; articles: number; mcqs: number; flashcards: number };

/** One name per unit: "Paediatrics", "Pediatrics and Child Health" and "Weekly Exam: Year 4: Paediatrics" are the same unit to a student. */
export const unitLabel = (category: string): string => {
  const name = canonicalUnit(getCategoryDisplayName(category || "")).trim();
  const code = /^MB(PE|SG)\s*\d{4}$/i.exec(name)?.[1]?.toUpperCase(); // filed under the course code alone
  if (code) return code === "PE" ? "Paediatrics and Child Health" : "Surgery";
  return !name || /^year\s*\d$/i.test(name) || name === "Uncategorized" ? "General notes" : name;
};

export const sameUnit = (a: string, b: string): boolean => unitLabel(a).toLowerCase() === unitLabel(b).toLowerCase();

/** A year's units, or with no year every subject on the site, with every spelling and label merged into one entry, biggest first. */
export function unitsOfYear(categories: CategoryCount[], year: number | null): UnitGroup[] {
  const map = new Map<string, UnitGroup & { top: number }>();
  for (const c of categories) {
    if (year ? getYearFromCategory(c.name) !== `Year ${year}` : /^(stories|uncategorized)$/i.test(c.name.trim())) continue;
    const name = unitLabel(c.name);
    const key = name.toLowerCase();
    const size = c.articles * 2 + c.mcqs + c.flashcards;
    const unit = map.get(key);
    if (!unit) { map.set(key, { key, name, category: c.name, articles: c.articles, mcqs: c.mcqs, flashcards: c.flashcards, top: size }); continue; }
    unit.articles += c.articles; unit.mcqs += c.mcqs; unit.flashcards += c.flashcards;
    if (size > unit.top) { unit.top = size; unit.category = c.name; }
  }
  return [...map.values()].map(({ top: _top, ...unit }) => unit)
    .filter((u) => u.articles + u.mcqs + u.flashcards > 0)
    .sort((a, b) => (b.articles + b.mcqs + b.flashcards) - (a.articles + a.mcqs + a.flashcards) || a.name.localeCompare(b.name));
}
