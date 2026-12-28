// Production AI transport: Supabase Edge Function (Neon remains the auth/data source).
// Ompath AI: finds what is on the site that matches a question, pulls the most relevant passages out of those notes,
// and asks the model to answer from them. If the model is down, the passages themselves are shown, so the student
// always gets something useful. If nothing on the site matches, the model answers from general knowledge and says so.
//
//   question ─► parseQuery (topic, year, what they want, spelling/abbreviation variants)
//            ─► retrieve   (database notes + library files + outline topics + shipped notes/papers + pages, several variants)
//            ─► rerank     (title/unit/year/intent boosts, duplicates dropped)
//            ─► passages   (best paragraphs of the top notes, scored by how many topic words they hold)
//            ─► answer     (model, streamed, grounded on those passages)  /  fallback (passages shown as the answer)
import { plainMessage } from "@/lib/plainMessage";
import { supabase } from "@/integrations/supabase/client";
import { onSubscriptionMode, subscriptionsOn } from "@/lib/subscriptionMode";
import { siteSearch, type SiteHit } from "@/lib/siteSearch";
import { PAPER_NOTES, STATIC_NOTES, loadStaticNoteText, type StaticNote } from "@/data/staticNotes";
import { parseQuery, scoringTerms, type ParsedQuery } from "@/lib/ompathAiQuery";

export type { ParsedQuery } from "@/lib/ompathAiQuery";
export { parseQuery, followUps } from "@/lib/ompathAiQuery";

export interface Passage { hitKey: string; title: string; text: string }
export interface Retrieval { parsed: ParsedQuery; hits: SiteHit[]; passages: Passage[]; grounded: boolean }

const strip = (s: string) => s
  .replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/<[^>]+>/g, " ").replace(/^#{1,6}\s*/gm, "").replace(/[*_`>|]/g, " ").replace(/\s+/g, " ").trim();

// ---------- shipped notes and papers (not in the database, so the normal search never sees them) ----------
function staticHits(p: ParsedQuery): SiteHit[] {
  const split = (x: string) => x.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  const topicTerms = [...new Set(split(p.topic))];
  const bonusTerms = [...new Set(p.expansions.flatMap(split))].filter((w) => !topicTerms.includes(w));
  if (!topicTerms.length) return [];
  const wantPapers = p.wants === "papers";
  const pool: StaticNote[] = wantPapers ? PAPER_NOTES : STATIC_NOTES.filter((n) => !n.paper);
  const docs = pool.map((n) => ({ n, title: n.title.toLowerCase(), meta: `${n.unit} ${n.group ?? ""} ${n.description}`.toLowerCase() }));
  // a word found in most notes (like "health" or "year") says little; a rare word says a lot
  const weight = (t: string) => Math.log(1 + docs.length / (1 + docs.filter((d) => d.title.includes(t) || d.meta.includes(t)).length));
  const w = new Map([...topicTerms, ...bonusTerms].map((t) => [t, weight(t)] as const));
  const need = topicTerms.reduce((s, t) => s + (w.get(t) ?? 0), 0);
  const out: SiteHit[] = [];
  for (const d of docs) {
    if (p.year && d.n.year !== p.year) continue;
    let got = 0;
    let score = 0;
    for (const t of topicTerms) {
      const inTitle = d.title.includes(t);
      if (inTitle || d.meta.includes(t)) { got += w.get(t) ?? 0; score += (inTitle ? 12 : 5) * (w.get(t) ?? 1); }
    }
    const coverage = got / (need || 1);
    if (coverage < 0.5) continue; // most of what was asked for must be there
    for (const t of bonusTerms) if (d.title.includes(t) || d.meta.includes(t)) score += 2 * (w.get(t) ?? 1);
    if (d.title.includes(p.topic.toLowerCase())) score += 20;
    if (d.n.unit.toLowerCase().includes(p.topic.toLowerCase())) score += 14;
    if (p.year && d.n.year === p.year) score += 8;
    out.push({
      key: `static-${d.n.slug}`, group: "Notes", title: d.n.title, subtitle: `Year ${d.n.year} · ${d.n.unit}${d.n.group ? ` · ${d.n.group}` : ""}${d.n.paper ? ` · ${d.n.paper.satLabel}` : ""}`,
      href: `/notes/${d.n.slug}`, kind: d.n.paper ? "paper" : "static", score: 50 + score + coverage * 30,
    });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, 14);
}

// ---------- ranking ----------
const GROUP_FOR_WANT: Record<string, string[]> = {
  notes: ["Notes"], papers: ["Notes"], files: ["Library files"], mcqs: ["MCQs & flashcards", "Notes"], flashcards: ["MCQs & flashcards"], timetable: ["Pages"], answer: ["Notes", "Library files"],
};
const normTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function rerank(hits: SiteHit[], p: ParsedQuery): SiteHit[] {
  const wantGroups = GROUP_FOR_WANT[p.wants] ?? [];
  const topic = p.topic.toLowerCase();
  const seenTitle = new Set<string>();
  const topicTerms = [...new Set(topic.split(/[^a-z0-9]+/).filter((w) => w.length >= 3))];
  const hay = (h: SiteHit) => `${h.title} ${h.subtitle}`.toLowerCase();
  // words that most candidates share ("drugs", "notes") are weak evidence; rare ones are strong
  const idf = new Map(topicTerms.map((t) => [t, Math.log(1 + hits.length / (1 + hits.filter((h) => hay(h).includes(t)).length))] as const));
  const idfSum = [...idf.values()].reduce((s, v) => s + v, 0) || 1;
  const coverageOf = new Map<string, number>();
  const scored = hits.map((h) => {
    let s = h.score;
    const t = h.title.toLowerCase();
    if (topicTerms.length) {
      const text = hay(h);
      const coverage = topicTerms.reduce((acc, w) => acc + (text.includes(w) ? idf.get(w) ?? 0 : 0), 0) / idfSum;
      coverageOf.set(h.key, coverage);
      s += 40 * coverage;
      if (topicTerms.length > 1 && coverage < 0.45 && h.kind !== "static" && h.kind !== "paper") s -= 28;
    }
    if (topic && t.includes(topic)) s += 18;
    if (wantGroups.includes(h.group)) s += 12;
    if (p.year) {
      const m = h.subtitle.match(/Year (\d)/);
      if (m) s += Number(m[1]) === p.year ? 14 : -12;
    }
    if (p.wants === "papers" && /past paper|cat\b|exam|supplementary|paper/i.test(`${h.title} ${h.subtitle}`)) s += 12;
    if (p.wants === "mcqs" && /mcq|quiz|questions/i.test(`${h.title} ${h.subtitle}`)) s += 12;
    if (p.wants !== "papers" && /scan|ocr|screenshot|camscanner|untitled/i.test(h.title)) s -= 14;
    return { ...h, score: s };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.filter((h) => {
    // weak matches are noise: a note that shares only a common word with a multi-word topic, or scores very low, is dropped
    const cov = coverageOf.get(h.key) ?? 1;
    if (h.score < 30) return false;
    if (topicTerms.length > 1 && cov < 0.3 && h.kind !== "static" && h.kind !== "paper" && h.group !== "Pages") return false;
    const k = normTitle(h.title) + h.group;
    if (seenTitle.has(k)) return false;
    seenTitle.add(k);
    return true;
  });
}

// ---------- passages ----------
function bestPassages(text: string, terms: string[], max = 3, size = 650): string[] {
  const body = strip(text);
  if (!body || !terms.length) return [];
  // split into sentence-ish chunks, then slide a window of ~size characters over them
  const sentences = body.split(/(?<=[.!?:])\s+(?=[A-Z0-9(])/).filter((s) => s.length > 25);
  const windows: { start: number; text: string; score: number }[] = [];
  for (let i = 0; i < sentences.length; i += 2) {
    let w = sentences[i];
    let j = i + 1;
    while (w.length < size && j < sentences.length) w += ` ${sentences[j++]}`;
    const low = w.toLowerCase();
    let score = 0;
    let covered = 0;
    for (const t of terms) {
      const n = low.split(t).length - 1;
      if (n) { covered++; score += Math.min(n, 3) * (t.length >= 6 ? 2 : 1); }
    }
    score += covered * 3;
    if (covered) windows.push({ start: i, text: w.length > size + 200 ? `${w.slice(0, size + 200)}…` : w, score });
  }
  windows.sort((a, b) => b.score - a.score);
  const picked: typeof windows = [];
  for (const w of windows) {
    if (picked.length >= max) break;
    if (picked.some((x) => Math.abs(x.start - w.start) < 3)) continue;
    picked.push(w);
  }
  return picked.sort((a, b) => a.start - b.start).map((w) => w.text);
}

async function articleText(id: string): Promise<string> {
  const { data } = await supabase.from("articles").select("content").eq("id", id).maybeSingle();
  return String(data?.content ?? "");
}

async function gatherPassages(hits: SiteHit[], p: ParsedQuery): Promise<Passage[]> {
  const terms = scoringTerms(p);
  const out: Passage[] = [];
  const noteHits = hits.filter((h) => h.group === "Notes" && h.kind !== "paper" && h.kind !== "mcq" && h.score >= 45);
  const targets = noteHits.slice(0, 4);
  const texts = await Promise.all(targets.map(async (h) => {
    try {
      if (h.key.startsWith("static-")) return await loadStaticNoteText(h.key.slice(7));
      if (h.key.startsWith("article-")) return await articleText(h.key.slice(8));
    } catch { /* a note that will not load is skipped */ }
    return "";
  }));
  targets.forEach((h, i) => {
    for (const t of bestPassages(texts[i], terms, i === 0 ? 3 : 2)) out.push({ hitKey: h.key, title: h.title, text: t });
  });
  return out.slice(0, 7);
}

// ---------- retrieval ----------
export interface FindOptions { /** Also look inside the text of notes. Slower, so the search page asks for it second. */ deep?: boolean; year?: string; contentType?: string; /** The student's own year: its notes come first. */ prefer?: number | null }
const findCache = new Map<string, { parsed: ParsedQuery; hits: SiteHit[]; related: string[] }>();
const predictionCache = new Map<string, { at: number; queries: string[] }>();
let lastPredictionAt = 0;

/** Optional AI query expansion. Local search always runs first; prediction is only used for weak matches. */
async function predictSearchQueries(input: string): Promise<string[]> {
  const key = input.trim().toLowerCase().replace(/\s+/g, " ");
  if (key.length < 4) return [];
  const cached = predictionCache.get(key);
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.queries;
  if (Date.now() - lastPredictionAt < 8_000) return [];
  lastPredictionAt = Date.now();
  try {
    const authAdapter = supabase.auth as typeof supabase.auth & { getJWTToken?: () => Promise<string | null> };
    const token = await authAdapter.getJWTToken?.();
    if (!token || token.split(".").length !== 3) return [];
    const response = await fetch(SUPABASE_AI_URL, {
      method: "POST",
      signal: AbortSignal.timeout(4_500),
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_AI_PUBLISHABLE_KEY,
        authorization: `Bearer ${token}`,
        "x-neon-authorization": `Bearer ${token}`,
      },
      body: JSON.stringify({ task: "search_predict", query: key }),
    });
    if (!response.ok) return [];
    const result = await response.json() as { predictions?: unknown };
    const queries = [...new Set((Array.isArray(result.predictions) ? result.predictions : [])
      .map((x) => String(x ?? "").trim())
      .filter((x) => x.length >= 3 && x.length <= 100 && x.toLowerCase() !== key))].slice(0, 3);
    predictionCache.set(key, { at: Date.now(), queries });
    if (predictionCache.size > 80) predictionCache.delete(predictionCache.keys().next().value as string);
    return queries;
  } catch {
    return [];
  }
}


/**
 * Everything on the site that matches what a student typed, understood the way Ompath AI understands it
 * (filler words dropped, typos and abbreviations fixed, the year read). Used by the AI and by the search page.
 */
export async function findHits(input: string, o: FindOptions = {}): Promise<{ parsed: ParsedQuery; hits: SiteHit[]; related: string[] }> {
  const ck = JSON.stringify([input.trim().toLowerCase(), o.deep ?? true, o.year ?? "", o.contentType ?? "", o.prefer ?? 0]);
  const cached = findCache.get(ck);
  if (cached) return cached;
  const parsed = parseQuery(input);
  const yearNum = Number(String(o.year ?? "").match(/\d+/)?.[0]) || parsed.year;
  const deepOn = o.deep ?? true;
  const longest = parsed.topic.split(" ").filter((w) => w.length >= 6).sort((x, y) => y.length - x.length)[0];
  const queries = [...new Set([parsed.topic, ...(longest && longest !== parsed.topic ? [longest] : []), ...parsed.expansions.slice(0, 3), parsed.raw].filter((q) => q.length >= 2))];
  const opts = { year: yearNum ? `Year ${yearNum}` : undefined, contentType: o.contentType || undefined, prefer: o.prefer ?? null };
  const runs = await Promise.all(queries.map((q, i) => siteSearch(q, { ...opts, deep: deepOn && (i === 0 || q === longest) }).catch(() => ({ hits: [] as SiteHit[], related: [] as string[] }))));
  // students often forget the year: if a year was given and nothing came back, drop the filter
  let all = runs.flatMap((r) => r.hits);
  // Predict alternate medical terminology only when ordinary retrieval is weak.
  // This never blocks the first-pass results and is cached/throttled to protect latency and quota.
  if (deepOn && all.length < 3 && !o.contentType) {
    const predicted = await predictSearchQueries(input);
    if (predicted.length) {
      const predictedRuns = await Promise.all(predicted.map((q) =>
        siteSearch(q, { ...opts, deep: false }).catch(() => ({ hits: [] as SiteHit[], related: [] as string[] }))
      ));
      all = [...all, ...predictedRuns.flatMap((r) => r.hits)];
    }
  }
  if (yearNum && !o.year && all.length < 3) {
    const loose = await siteSearch(parsed.topic, { deep: deepOn, contentType: o.contentType || undefined }).catch(() => ({ hits: [] as SiteHit[], related: [] as string[] }));
    all = [...all, ...loose.hits];
  }
  const merged = new Map<string, SiteHit>();
  for (const h of [...all, ...(o.contentType ? [] : staticHits({ ...parsed, year: yearNum ?? parsed.year }))]) {
    const prev = merged.get(h.key);
    merged.set(h.key, prev ? { ...prev, score: Math.max(prev.score, h.score) + 4 } : h); // found by several variants: more likely right
  }
  const hits = rerank([...merged.values()], { ...parsed, year: yearNum ?? parsed.year }).slice(0, 40);
  const out = { parsed, hits, related: [...new Set(runs.flatMap((r) => r.related))].slice(0, 8) };
  findCache.set(ck, out);
  if (findCache.size > 40) findCache.delete(findCache.keys().next().value as string);
  return out;
}

export async function retrieve(input: string, prefer: number | null = null): Promise<Retrieval> {
  const { parsed, hits: found } = await findHits(input, { prefer });
  const hits = found.slice(0, 30);
  const passages = parsed.wants === "timetable" || parsed.wants === "files" ? [] : await gatherPassages(hits, parsed);
  const topicWords = [...new Set(parsed.topic.split(/[^a-z0-9]+/).filter((w) => w.length >= 3))];
  const needed = Math.max(1, Math.ceil(topicWords.length * 0.6));
  const onTopic = (txt: string) => topicWords.filter((w) => txt.toLowerCase().includes(w)).length >= needed;
  const topScore = hits[0]?.score ?? 0;
  const grounded = passages.some((x) => onTopic(x.text)) || (topScore >= 90 && hits.slice(0, 3).some((h) => h.group !== "Pages" && onTopic(`${h.title} ${h.subtitle}`)));
  return { parsed, hits, passages, grounded };
}

// ---------- answer ----------
export interface AiTurnInput { question: string; history: { role: "user" | "assistant"; content: string }[]; retrieval: Retrieval }

/** What we send the model for one question: the matching items and the passages we pulled from them. */
function buildSources(r: Retrieval) {
  const byKey = new Map(r.hits.map((h) => [h.key, h] as const));
  const withText = new Set(r.passages.map((p) => p.hitKey));
  const sources = r.passages.reduce<Record<string, string[]>>((acc, p) => { (acc[p.hitKey] ??= []).push(p.text); return acc; }, {});
  const list = [...withText].map((k) => ({ kind: "site", title: byKey.get(k)?.title ?? "", subtitle: byKey.get(k)?.subtitle ?? "", snippet: (sources[k] ?? []).join(" … ").slice(0, 2600) }));
  for (const h of r.hits.slice(0, 8)) if (!withText.has(h.key) && list.length < 8) list.push({ kind: "site", title: h.title, subtitle: h.subtitle, snippet: h.snippet ?? "" });
  return list;
}

const SUPABASE_AI_URL = "https://rcntjfzivtnijnkliouc.supabase.co/functions/v1/ompath-ai";
// A Supabase publishable key is designed to be included in browser requests.
const SUPABASE_AI_PUBLISHABLE_KEY = "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP";

/** One admin-only, low-frequency review of a reusable page template through the production Ompath AI gateway. */
export async function reviewPageTemplate(prompt: string): Promise<string> {
  const authAdapter = supabase.auth as typeof supabase.auth & {
    getJWTToken?: () => Promise<string | null>;
  };
  const accessToken = await authAdapter.getJWTToken?.();
  if (!accessToken || accessToken.split(".").length !== 3) {
    throw new Error("Your secure admin session is unavailable. Please sign in again.");
  }
  const response = await fetch(SUPABASE_AI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_AI_PUBLISHABLE_KEY,
      authorization: `Bearer ${accessToken}`,
      "x-neon-authorization": `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      task: "provider_call",
      provider: "auto",
      prompt: prompt.slice(0, 12000),
      plain: true,
      temperature: 0.1,
      maxTokens: 1200,
      timeoutMs: 30000,
    }),
    signal: AbortSignal.timeout(32000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result?.text !== "string" || !result.text.trim()) {
    throw new Error(plainMessage(String(result?.message || result?.error || result?.detail || "").slice(0, 220), "Ompath AI could not check this just now. Please try again."));
  }
  return result.text;
}

export interface StreamHandlers { onText: (full: string) => void; signal?: AbortSignal }

/** Sends grounded Ompath AI prompts through the dedicated Supabase Edge Function. */
export async function streamAnswer(t: AiTurnInput, h: StreamHandlers): Promise<string> {
  const question = t.retrieval.grounded
    ? t.question
    : `${t.question}\n\n(Nothing on Ompath Study matched this. Answer from sound general medical knowledge and begin by saying it is general guidance, not from the site's notes.)`;
  const sources = buildSources(t.retrieval);
  const sourceContext = sources.length
    ? "\n\nSite sources (use these first; identify the relevant note and do not invent details):\n" +
      sources.map((s, i) => `[${i + 1}] ${s.title}${s.subtitle ? ` — ${s.subtitle}` : ""}\n${s.snippet}`).join("\n\n")
    : "";
  const system = `You are Ompath AI, the study assistant of Ompath Study, a medical study site used by medical and clinical students in many countries, including low-resource hospitals.
Teach clinical reasoning from foundations, not by listing facts the student may not understand. Keep every answer tightly matched to the exact question and topic; do not drift into adjacent subjects or attach a generic wound-healing overview to a haemostasis question. Distinguish clearly between haemostasis (the immediate process that stops bleeding) and later tissue repair/wound healing. Never invent a time course, sequence, threshold or causal relationship to make an explanation sound complete. Explain physiological processes with accurate timing and overlap: do not turn a useful teaching sequence into a false claim that each biological step must finish before the next begins. For haemostasis specifically, distinguish the immediate vascular response, platelet adhesion/activation/aggregation and fibrin formation; these processes overlap, and platelet activity and coagulation are not required to wait until vasoconstriction has finished. Keep haemostasis separate from later wound-healing and tissue-repair phases.
For an unfamiliar disease or concept, begin with a plain-language definition and explain the normal anatomy or physiology needed to understand it. Define every important medical term in simple words before relying on it. Then explain the abnormal process as a clear cause-and-effect chain, followed by clinical features, investigations and management at the appropriate level.
For MCQs and exam questions, translate the stem into plain English, identify the concept being tested, build the underlying concept from basics, explain why the correct option follows, and briefly eliminate the distractors. Do not jump straight to the answer plus advanced terminology.
Use a consistent, readable answer structure: (1) state the direct answer or key idea, (2) explain the concept from first principles, (3) connect the mechanism to the finding or clinical consequence, and (4) finish with a concise examination takeaway. Use meaningful Markdown headings (##), short paragraphs and bullets. Use a table only when genuinely comparing two or more items; never output empty, one-column or decorative tables. Do not repeat the same fact in multiple sections, add unrelated sections, paste raw source fragments, or use excessive bolding. For an MCQ, explain the stem and tested concept before the answer when teaching is requested; if the user only asks for the answer, be concise. Make every heading specific to the question.
When the student says they do not understand, are confused, or asks for an explanation again, use the recent conversation to identify the same concept. Change teaching strategy substantially: do not repeat or merely paraphrase the previous answer. Return to the exact prerequisite they are missing, use everyday language and one concrete analogy, define terms one at a time, and explain one link in the mechanism at a time. Pause after a small comprehension check rather than overwhelming them with a full topic dump.
Use supplied Site sources first, identify the note they come from, and add standard medical knowledge only to fill gaps.
Never provide drug doses. Explain medicine classes and why they are chosen. For emergencies, advise urgent medical care.
Interpret likely medical typos and abbreviations generously; clarify only when genuinely ambiguous.
Be warm, accurate, plain-language and exam-aware.${sourceContext}`;
  const messages = [
    { role: "system", content: system },
    ...t.history.slice(-6).filter((m) => m && (m.role === "user" || m.role === "assistant"))
      .map((m) => ({ role: m.role, content: String(m.content).slice(0, 3000) })),
    { role: "user", content: question.slice(0, 8000) },
  ];
  // Neon Auth's Supabase compatibility getSession() can expose the opaque
  // Better Auth session token. The adapter's getJWTToken() returns the signed
  // JWT required by Supabase Edge Functions and Neon Data API.
  const authAdapter = supabase.auth as typeof supabase.auth & {
    getJWTToken?: () => Promise<string | null>;
  };
  const accessToken = await authAdapter.getJWTToken?.();
  if (!accessToken || accessToken.split(".").length !== 3) {
    throw new Error("Please sign out and sign in again.");
  }
  const response = await fetch(SUPABASE_AI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": SUPABASE_AI_PUBLISHABLE_KEY,
      authorization: `Bearer ${accessToken}`,
      "x-neon-authorization": `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      feature: "ompath_ai_questions",
      messages,
      temperature: 0.4,
      max_tokens: 2400,
      timeout_ms: 60000,
    }),
    signal: h.signal,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reason = result?.error === "login_required"
      ? "Please sign in to use Ompath AI."
      : result?.error === "limit"
        ? "You have reached your current Ompath AI allowance."
        : plainMessage(result?.message || result?.detail || result?.error, "Ompath AI is busy right now. Please try again in a moment.");
    throw new Error(reason);
  }
  const answer = result?.choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim()) throw new Error("That did not come through. Please ask again.");
  h.onText(answer);
  return answer;
}

/** Used when the model is unavailable: the matching passages, laid out as an answer. */
export function extractiveAnswer(r: Retrieval): string {
  if (!r.passages.length) {
    return r.hits.length
      ? "The AI writer is busy right now, but these are the matching notes and files. Tap one to read it."
      : "I could not find anything about that on Ompath Study. Try different words, or ask me again in a minute.";
  }
  const byTitle = new Map<string, string[]>();
  const seen = new Set<string>();
  for (const passage of r.passages) {
    const text = passage.text.replace(/\\s+/g, " ").trim();
    const key = text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!text || key.length < 40 || seen.has(key)) continue;
    seen.add(key);
    const list = byTitle.get(passage.title) ?? [];
    if (list.length < 2) list.push(text);
    byTitle.set(passage.title, list);
  }
  const parts = [...byTitle.entries()].slice(0, 3).map(([title, texts]) =>
    `### ${title}\n${texts.map((text) => `- ${text}`).join("\n")}`
  );
  return `I could not generate a fresh AI explanation just now. These are the most relevant excerpts I found in your Ompath Study notes:\n\n${parts.join("\n\n")}\n\nYou can open any source below to read the complete note.`;
}

// ---------- daily allowance (the model costs money, so guests get a fair daily number of questions) ----------
const USAGE_KEY = "ompath_ai_usage";
export let FREE_DAILY_QUESTIONS = Number.MAX_SAFE_INTEGER;
const today = () => new Date().toISOString().slice(0, 10);
export function questionsUsedToday(): number {
  try { const v = JSON.parse(localStorage.getItem(USAGE_KEY) ?? "null"); return v?.day === today() ? Number(v.n) || 0 : 0; } catch { return 0; }
}
export function countQuestion() {
  try { localStorage.setItem(USAGE_KEY, JSON.stringify({ day: today(), n: questionsUsedToday() + 1 })); } catch { /* storage blocked */ }
}

// ---------- picture questions (images cost bandwidth, so free accounts get a daily number) ----------
const PIC_KEY = "ompath_ai_pictures";
export let FREE_DAILY_PICTURES = Number.MAX_SAFE_INTEGER;
export function picturesUsedToday(): number {
  try { const v = JSON.parse(localStorage.getItem(PIC_KEY) ?? "null"); return v?.day === today() ? Number(v.n) || 0 : 0; } catch { return 0; }
}
export function countPictures(n: number) {
  try { localStorage.setItem(PIC_KEY, JSON.stringify({ day: today(), n: picturesUsedToday() + n })); } catch { /* storage blocked */ }
}

// ---------- free answers (the first batch of each subject is free every day) ----------
const REVEAL_KEY = "ompath_ai_reveals";
export let FREE_REVEALS_PER_SUBJECT = Number.MAX_SAFE_INTEGER;
type RevealLog = { day: string; ids: Record<string, string[]> };
function readReveals(): RevealLog {
  try { const v = JSON.parse(localStorage.getItem(REVEAL_KEY) ?? "null") as RevealLog | null; if (v?.day === today() && v.ids) return v; } catch { /* none */ }
  return { day: today(), ids: {} };
}
export const freeRevealsLeft = (subject: string) => Math.max(0, FREE_REVEALS_PER_SUBJECT - (readReveals().ids[subject]?.length ?? 0));
/** True if this answer may be shown: already opened today, or there is still free allowance (which it then uses). */
export function spendFreeReveal(subject: string, id: string): boolean {
  const log = readReveals();
  const used = log.ids[subject] ?? [];
  if (used.includes(id)) return true;
  if (used.length >= FREE_REVEALS_PER_SUBJECT) return false;
  log.ids[subject] = [...used, id];
  try { localStorage.setItem(REVEAL_KEY, JSON.stringify(log)); } catch { /* storage blocked */ }
  return true;
}

// Free daily allowances only apply while subscriptions are switched on in Admin; otherwise everything is unlimited.
const applyAllowances = (on: boolean) => {
  FREE_DAILY_QUESTIONS = on ? 8 : Number.MAX_SAFE_INTEGER;
  FREE_DAILY_PICTURES = on ? 15 : Number.MAX_SAFE_INTEGER;
  FREE_REVEALS_PER_SUBJECT = on ? 5 : Number.MAX_SAFE_INTEGER;
};
applyAllowances(subscriptionsOn());
onSubscriptionMode(applyAllowances);
