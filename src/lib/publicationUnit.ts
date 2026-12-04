import { getAcademicYears, getSemestersForYear, getUnitsForYear } from "@/lib/academic";

export interface PublicationUnitMetadata {
  unit_id?: string;
  unit?: string;
  semester_number?: number;
}

const normalise = (value: string) => value.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
const aliases: Record<string, string[]> = {
  "general surgery": ["surgery"],
  "pediatrics and child health": ["paediatrics", "pediatrics", "paediatrics and child health"],
  "paediatrics and child health": ["pediatrics", "paediatrics"],
};

/** Resolve a year-prefixed admin category to exactly one canonical curriculum unit. Ambiguous labels are deliberately left unlinked. */
export async function resolvePublicationUnit(category: string): Promise<PublicationUnitMetadata> {
  const match = /^Year\s*([1-6])\s*:\s*(.+)$/i.exec(String(category || "").trim());
  if (!match) return {};
  const yearNumber = Number(match[1]);
  const subject = normalise(match[2]);
  const units = await getUnitsForYear(yearNumber).catch(() => []);
  const candidates = units.filter((unit) => {
    if (unit.legacy_category && unit.legacy_category === category) return true;
    const names = [unit.name, unit.short_name || ""].map(normalise);
    const equivalent = [subject, ...(aliases[normalise(unit.name)] || [])];
    return names.some((name) => equivalent.includes(name)) || equivalent.includes(subject) && names.includes("surgery");
  });
  if (candidates.length !== 1) return {};
  const unit = candidates[0];
  const semesters = await getSemestersForYear(yearNumber).catch(() => []);
  const semester = semesters.find((item) => item.id === unit.semester_id);
  return { unit_id: unit.id, unit: unit.name, ...(semester?.semester_number ? { semester_number: semester.semester_number } : {}) };
}
