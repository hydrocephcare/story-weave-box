/**
 * Resolves legacy content categories to the canonical Neon curriculum units.
 * Academic year is always taken from units.academic_year_id -> academic_years.year_number;
 * titles are never used to infer a student's year.
 */

const clean = (value) => String(value || "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/&/g, " and ")
  .replace(/[^a-z0-9]+/g, " ")
  .trim()
  .replace(/\s+/g, " ");

export function normalizeCurriculumName(value) {
  return clean(String(value || "")
    .replace(/^(?:weekly|spot)\s+exam\s*:?\s*/i, "")
    .replace(/^year\s*\d+\s*:\s*/i, ""));
}

const ALIASES = new Map([
  ["paediatrics", "pediatrics and child health"],
  ["pediatrics", "pediatrics and child health"],
  ["child health", "pediatrics and child health"],
  ["surgery", "general surgery"],
  ["psychiatry", "mental health psychiatry"],
  ["mental health", "mental health psychiatry"],
  ["obs gynae", "obstetrics and gynaecology"],
  ["ob gyn", "obstetrics and gynaecology"],
  ["human anatomy i", "anatomy"],
]);

function alias(value) {
  const normalized = normalizeCurriculumName(value);
  return ALIASES.get(normalized) || normalized;
}

const YEAR4_SPECIALTIES = new Set([
  "internal medicine",
  "general surgery",
  "pediatrics and child health",
  "obstetrics and gynaecology",
  "mental health psychiatry",
]);

export function canonicalYear4SpecialtyName(value) {
  const key = alias(value);
  return YEAR4_SPECIALTIES.has(key) ? key : null;
}

export function canonicalizeYear4Unit(unit, index) {
  if (!unit || Number(unit.yearNumber) !== 4) return unit || null;
  const key = canonicalYear4SpecialtyName(unit.name);
  return key ? index.byYearAndName.get("4:" + key) || unit : unit;
}

export function buildCurriculumIndex(rows = []) {
  const byId = new Map();
  const byYearAndName = new Map();
  const byName = new Map();
  for (const row of rows) {
    const unit = {
      id: String(row.id),
      name: String(row.name || ""),
      slug: String(row.slug || ""),
      shortName: String(row.short_name || ""),
      legacyCategory: String(row.legacy_category || ""),
      academicYearId: String(row.academic_year_id || ""),
      yearNumber: Number(row.year_number) || 0,
    };
    byId.set(unit.id, unit);
    const names = [unit.name, unit.slug, unit.shortName, unit.legacyCategory].filter(Boolean);
    for (const name of names) {
      const normalized = normalizeCurriculumName(name);
      const key = ALIASES.get(normalized) || normalized;
      if (!key) continue;
      const yearKey = unit.yearNumber + ":" + key;
      if (!byYearAndName.has(yearKey) || normalized === key) byYearAndName.set(yearKey, unit);
      if (!byName.has(key)) byName.set(key, []);
      if (!byName.get(key).some((existing) => existing.id === unit.id)) byName.get(key).push(unit);
    }
  }
  return { byId, byYearAndName, byName };
}

export function resolveCurriculumUnit(record, index) {
  const explicitId = String(record?.unit_id || "").trim();
  if (explicitId && index.byId.has(explicitId)) return index.byId.get(explicitId);

  const category = String(record?.category || "");
  const yearMatch = /(?:^|\b)year\s*(\d+)\s*:/i.exec(category);
  const yearNumber = yearMatch ? Number(yearMatch[1]) : 0;
  const candidates = [normalizeCurriculumName(category), record?.legacy_category, record?.unit]
    .filter(Boolean)
    .map(alias);
  for (const candidate of candidates) {
    if (yearNumber) {
      const match = index.byYearAndName.get(yearNumber + ":" + candidate);
      if (match) return match;
      continue;
    }
    const matches = index.byName.get(candidate) || [];
    if (matches.length === 1) return matches[0];
  }
  return null;
}

/** Fairly rotates units so a year with more source material cannot starve other years. */
export function rotateUnitsByYear(candidates, maxUnits, counts = new Map(), score = () => 0) {
  const pool = [...candidates];
  const selected = [];
  const made = new Map(counts);
  while (selected.length < maxUnits && pool.length) {
    pool.sort((a, b) =>
      (made.get(a.unit.yearNumber) || 0) - (made.get(b.unit.yearNumber) || 0)
      || score(b) - score(a)
      || a.unit.name.localeCompare(b.unit.name)
    );
    const next = pool.shift();
    selected.push(next);
    made.set(next.unit.yearNumber, (made.get(next.unit.yearNumber) || 0) + 1);
  }
  return selected;
}
