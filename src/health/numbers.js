// The sums behind the calculators. Adults only, except where it says otherwise. Limits as used by WHO and the NHS.
const DAY = 86_400_000;
export function bmi(kg, cm) {
  const v = Math.round((kg / (cm / 100) ** 2) * 10) / 10;
  const band = v < 18.5 ? "under" : v < 25 ? "healthy" : v < 30 ? "over" : "obese", m2 = (cm / 100) ** 2;
  return { value: v, band, from: Math.ceil(18.5 * m2), to: Math.floor(24.9 * m2) };
}
/** WHO and Kenya use 140/90 for high blood pressure. 180/120 needs care today, or at once with symptoms. */
export function pressure(top, low) {
  if (top >= 180 || low >= 120) return "crisis";
  if (top >= 140 || low >= 90) return "high";
  if (top >= 120 || low >= 80) return "raised";
  if (top < 90 || low < 60) return "low";
  return "normal";
}
/** Blood sugar in mmol/L. when: "fasting" or "random". */
export function sugar(v, when) {
  if (v < 4) return "low";
  if (when === "fasting") return v >= 7 ? "diabetes" : v >= 6.1 ? "raised" : "normal";
  return v >= 11.1 ? "diabetes" : v >= 7.8 ? "raised" : "normal";
}
export const mgToMmol = (mg) => Math.round((mg / 18) * 10) / 10;
const add = (iso, days) => new Date(Date.parse(iso + "T00:00:00Z") + days * DAY).toISOString().slice(0, 10);
/** From the first day of the last period: due date (280 days for a 28-day cycle), and how far along on a given day. */
export function pregnancy(lastPeriod, cycle, today) {
  const days = Math.floor((Date.parse(today + "T00:00:00Z") - Date.parse(lastPeriod + "T00:00:00Z")) / DAY) - (cycle - 28);
  return { due: add(lastPeriod, 280 + cycle - 28), weeks: Math.floor(days / 7), days: ((days % 7) + 7) % 7, ok: days >= 0 && days <= 308 };
}
/** The likely fertile days of the next cycle: five days before ovulation to the day after it. Ovulation comes about 14 days before a period. */
export const cycleDays = (lastPeriod, cycle) => ({ next: add(lastPeriod, cycle), ovulation: add(lastPeriod, cycle - 14), from: add(lastPeriod, cycle - 19), to: add(lastPeriod, cycle - 13) });
/** Heart rate zones by age: 64 to 76 percent of the highest rate is moderate, 77 to 93 vigorous (CDC). */
export function heartZones(age) { const top = 220 - age, p = (x) => Math.round(top * x); return { top, moderate: [p(0.64), p(0.76)], vigorous: [p(0.77), p(0.93)] }; }
/** Daily energy by Mifflin and St Jeor. level: 1.2 mostly sitting, 1.375 light, 1.55 moderate, 1.725 hard. */
export const energy = (sex, kg, cm, age, level) => Math.round(((10 * kg + 6.25 * cm - 5 * age + (sex === "m" ? 5 : -161)) * level) / 50) * 50;
