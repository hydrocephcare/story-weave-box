// Pure, dependency-free helpers for OmpathStudy Learning Intelligence (issue #216).
export const MAX_BATCH_EVENTS = 500;
export const PAIRING_TTL_MS = 10 * 60 * 1000;
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

export async function sha256Hex(text) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)))));
}
export function randomToken(prefix = "oli") {
  return `${prefix}_${hex(crypto.getRandomValues(new Uint8Array(32)))}`;
}
// 8 chars from an unambiguous alphabet, e.g. "K7QM-3XPD".
export function pairingCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const c = [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
  return `${c.slice(0, 4)}-${c.slice(4)}`;
}
export const normaliseCode = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const bearer = (h) => { const m = /^Bearer\s+(\S+)$/i.exec(String(h || "")); return m ? m[1] : ""; };

// Deterministic key so a re-sent review is never double counted (device id is not part of it:
// the same Anki review synced from a second device is the same event).
export const eventKey = (deck, cardId, reviewId) => `${cardId}:${reviewId}`;

// Validate one batch. Never trusts a client user id; returns {ok, events} or {ok:false,error}.
export function validateBatch(body, allowedDecks = null) {
  if (!body || typeof body !== "object") return { ok: false, error: "Body must be a JSON object." };
  const batchId = String(body.batchId || "");
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(batchId)) return { ok: false, error: "batchId must be 8-80 URL-safe characters." };
  if (!Array.isArray(body.events)) return { ok: false, error: "events must be an array." };
  if (body.events.length === 0) return { ok: false, error: "events must not be empty." };
  if (body.events.length > MAX_BATCH_EVENTS) return { ok: false, error: `At most ${MAX_BATCH_EVENTS} events per batch.` };
  const events = [];
  for (const [i, e] of body.events.entries()) {
    const deck = String(e?.deck ?? "").slice(0, 200);
    const cardId = Number(e?.cardId), reviewId = Number(e?.reviewId);
    const ease = Number(e?.ease);
    if (!deck || !Number.isSafeInteger(cardId) || cardId <= 0 || !Number.isSafeInteger(reviewId) || reviewId <= 0)
      return { ok: false, error: `Event ${i} needs deck, cardId and reviewId.` };
    if (!Number.isInteger(ease) || ease < 1 || ease > 4) return { ok: false, error: `Event ${i}: ease must be 1-4.` };
    if (allowedDecks && !allowedDecks.includes(deck)) return { ok: false, error: `Event ${i}: deck is not selected for sync.` };
    const when = new Date(reviewId); // Anki review ids are epoch milliseconds
    if (Number.isNaN(when.getTime()) || when.getUTCFullYear() < 2015 || when.getTime() > Date.now() + 864e5)
      return { ok: false, error: `Event ${i}: reviewId is not a plausible timestamp.` };
    const num = (v) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : null);
    events.push({
      key: eventKey(deck, cardId, reviewId), deck, cardId, noteId: num(e.noteId) > 0 ? num(e.noteId) : null,
      reviewedAt: when.toISOString(), ease, intervalDays: num(e.interval), durationMs: num(e.timeMs), kind: num(e.type),
    });
  }
  return { ok: true, batchId, events };
}

// Weekly synthesis window: Thursday 00:00 Africa/Nairobi (UTC+3, no DST) == Wednesday 21:00 UTC.
const NAIROBI_MS = 3 * 3600e3;
export function weeklyWindow(now = new Date()) {
  const local = new Date(now.getTime() + NAIROBI_MS); // shifted so UTC getters read Nairobi wall time
  const dow = local.getUTCDay(); // 4 = Thursday
  const sinceThu = (dow - 4 + 7) % 7;
  const startLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - sinceThu);
  const start = new Date(startLocal - NAIROBI_MS);
  return { start, end: new Date(start.getTime() + 7 * 864e5), key: start.toISOString().slice(0, 10) };
}

// Explainable per-topic profile from per-deck aggregates. Anki ratings are an imperfect proxy
// for understanding, so every verdict carries its evidence and a "not enough data" state.
export const MIN_REVIEWS = 10;
export function buildProfile(rows, now = new Date()) {
  const topics = rows.filter((r) => !String(r.deck_name).split("::").some((part) => part.trim().toLowerCase() === "archive")).map((r) => {
    const reviews = Number(r.reviews) || 0, again = Number(r.again) || 0;
    const parts = String(r.deck_name).split("::");
    const rate = reviews ? again / reviews : 0;
    const recent = Number(r.recent_reviews) || 0, recentAgain = Number(r.recent_again) || 0;
    let status = "not_enough_data";
    if (reviews >= MIN_REVIEWS) status = rate >= 0.3 ? "weak" : rate >= 0.15 ? "shaky" : "steady";
    const days = r.last_at ? Math.max(0, Math.floor((now - new Date(r.last_at)) / 864e5)) : null;
    const why = reviews < MIN_REVIEWS
      ? `Only ${reviews} review${reviews === 1 ? "" : "s"} so far; at least ${MIN_REVIEWS} are needed before judging this topic.`
      : `${again} of ${reviews} reviews (${Math.round(rate * 100)}%) were rated Again` + (recent ? `; ${recentAgain} of ${recent} in the last 7 days.` : "; none in the last 7 days.");
    return { topic: parts[parts.length - 1], group: parts.slice(0, -1).join(" › "), deck: r.deck_name, reviews, againRate: Math.round(rate * 100) / 100,
      recentReviews: recent, lastReviewedDaysAgo: days, avgSeconds: r.avg_ms ? Math.round(Number(r.avg_ms) / 100) / 10 : null, status, why };
  });
  const order = { weak: 0, shaky: 1, steady: 2, not_enough_data: 3 };
  topics.sort((a, b) => order[a.status] - order[b.status] || b.reviews - a.reviews);
  return { topics, totalReviews: topics.reduce((s, t) => s + t.reviews, 0), note: "Based on your Anki ratings only; treat as a guide, not a grade." };
}

// Weekly digest: deterministic, grounded only in the student's own profile (no AI claims).
export function buildDigest(profile, win) {
  const focus = profile.topics.filter((t) => t.status === "weak" || t.status === "shaky").slice(0, 3);
  return {
    window: win.key, generatedFrom: "own_anki_reviews", totalReviews: profile.totalReviews,
    focus: focus.map((t) => ({ topic: t.topic, deck: t.deck, status: t.status, evidence: t.why })),
    message: focus.length ? `This week, revisit ${focus.map((t) => t.topic).join(", ")}.` : profile.totalReviews ? "No weak topics found this week. Keep your routine." : "No reviews synced yet.",
    note: profile.note,
  };
}

// Prompt for an optional AI study aid. Grounding rule: only the student's own topic names and
// evidence are supplied; the model must not state clinical facts, only point to the student's notes/cards.
export function groundedPrompt(digest) {
  return {
    system: "You write a short, encouraging study plan. Use ONLY the topics and evidence given. Do NOT state any medical facts, doses or diagnoses. Suggest study actions (review cards, redo MCQs, summarise notes) only.",
    user: JSON.stringify({ focus: digest.focus }),
    provenance: { source: "oli_digest", window: digest.window, version: 1 },
  };
}
