// Turns the noisy text of a contributed paper into clean, structured questions through the AI gateway, in small
// pieces that run side by side (a single long request would time out on the free models).
const AI_URL = "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai";
const AI_PUBLISHABLE_KEY = "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP";

/** Splits at question numbers ("12." or "12)") into pieces of about six to eight questions. */
export function chunkQuestions(text, maxChars = 5200, maxQuestions = 8) {
  const lines = String(text || "").split(/\r?\n/);
  const starts = [];
  lines.forEach((line, i) => { if (/^\s*\(?\d{1,3}\s*[.)]\s*\S/.test(line)) starts.push(i); });
  if (starts.length < 2) return [String(text || "").slice(0, 9000)];
  const pieces = [];
  let current = [], count = 0, size = 0;
  starts.forEach((from, k) => {
    const block = lines.slice(from, starts[k + 1] ?? lines.length).join("\n");
    if (current.length && (size + block.length > maxChars || count >= maxQuestions)) { pieces.push(current.join("\n")); current = []; count = 0; size = 0; }
    current.push(block); count += 1; size += block.length;
  });
  if (current.length) pieces.push(current.join("\n"));
  return pieces;
}

async function askPiece(text, meta, guestIp) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(AI_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: AI_PUBLISHABLE_KEY, "x-ompath-guest-ip": String(guestIp || "contribute").slice(0, 80) },
        body: JSON.stringify({ task: "public_tidy", text: text.slice(0, 9000), unit: meta.unit, exam: meta.exam, university: meta.university }),
        signal: AbortSignal.timeout(70000),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && Array.isArray(data.questions) && data.questions.length) return data.questions;
      if (response.status === 429) return [];
    } catch { /* try once more */ }
  }
  return [];
}

export async function tidyPaper({ content, unit, exam, university }, guestIp) {
  const pieces = chunkQuestions(content);
  const results = await Promise.all(pieces.slice(0, 14).map((piece) => askPiece(piece, { unit, exam, university }, guestIp)));
  const byNumber = new Map();
  let loose = 0;
  for (const q of results.flat()) {
    const key = q.n || `x${loose++}`;
    const prior = byNumber.get(key);
    if (!prior || String(q.q).length > String(prior.q).length) byNumber.set(key, q);
  }
  const all = [...byNumber.values()].sort((a, b) => (a.n || 999) - (b.n || 999));
  return { mcqs: all.filter((q) => q.type === "mcq"), written: all.filter((q) => q.type === "written"), pieces: pieces.length };
}
