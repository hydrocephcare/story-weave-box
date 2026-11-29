export function isoWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return String(d.getUTCFullYear()) + "-W" + String(week).padStart(2, "0");
}

export function shuffleQuestions(items, seed = "") {
  const output = [...(Array.isArray(items) ? items : [])];
  let state = 2166136261;
  for (const char of String(seed || "ompath-exam")) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  const random = () => {
    state += 0x6D2B79F5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = output.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [output[i], output[j]] = [output[j], output[i]];
  }
  return output;
}

export function disciplineForUnit(name = "") {
  const value = String(name).toLowerCase();
  if (value.includes("histolog")) return "Histology";
  if (value.includes("embryolog")) return "Embryology";
  if (value.includes("anatom")) return "Gross Anatomy";
  return String(name).trim() || "Clinical Medicine";
}
