export interface AcademicUnitIdentity {
  id: string;
  name: string;
  yearNumber: number;
  categories: string[];
}

export interface ResourceUnitIdentity {
  unit_id?: string | null;
  category?: string | null;
  unit?: string | null;
  academic_year?: number | string | null;
}

/** Strict unit membership: canonical unit IDs win; otherwise require a year-specific category or an explicit year + unit pair. */
export function resourceBelongsToAcademicUnit(resource: ResourceUnitIdentity, target: AcademicUnitIdentity): boolean {
  if (resource.unit_id) return resource.unit_id === target.id;
  const resourceYear = Number(resource.academic_year);
  if (resource.academic_year != null && resource.academic_year !== "" && resourceYear !== target.yearNumber) return false;
  if (resource.category && target.categories.includes(resource.category)) return true;
  if (!Number.isInteger(resourceYear) || resourceYear !== target.yearNumber) return false;
  const normalise = (value: string) => value.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
  return Boolean(resource.unit && normalise(resource.unit) === normalise(target.name));
}
