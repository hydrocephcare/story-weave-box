// Topic pages: /topic/<slug> gathers everything the site teaches about one subject (a disease, a bone, a process) onto one page.
// The files are built from the notes, MCQs and essays by scripts/topics/build-topics.mjs and served from /topics/.
import { keep, recall } from "@/lib/savedYear";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { buildBlogPath } from "@/lib/store";
import { type PartialPage, writeTopicPage, topicWriteStatus, looksLikeBot, clearAiWriteCooldown } from "@/lib/topicWriter";
import { matchTopicIndex } from "@/lib/topicSearchMatch";
import { isComprehensiveTopicPage } from "@/lib/topicQuality.js";
import { addressOf } from "@/lib/hosts.js";

export interface TopicIndexItem { s: string; n: string; c: string; y: number[]; d: number; q: number; i: number; a: string[]; ai: number; /** words the page itself teaches */ w?: number }
export interface TopicSource { t: string; u: string; k: "note" | "article"; y: number | null; n: string; m: number }
export interface TopicSet { t: string; u: string; k: "mcq" | "essay"; y: number | null; n: string }
export interface TopicSnippet { t: string; u: string; s: string }
export interface TopicImage { u: string; a: string; p: string; s: string }
export interface TopicQuestion { q: string; o: string[]; a: number; e: string; u: string; s: string }
export interface TopicEssay { q: string; m: string; k: number | null; u: string; s: string }
/** A full write-up of a topic: written by AI from the site's own notes plus standard medical knowledge, saved once, shown to everyone. */
export interface TopicVisual { u: string; full: string; title: string; credit: string; licence: string; page: string }
export interface AiPage {
  medical?: boolean;
  summary: string;
  clinicalScope?: string;
  aiReview?: { status: string; model?: string; provider?: string; reviewedAt?: string; issues?: { severity: string; where?: string; problem?: string; fix?: string }[] };
  aka?: string[];
  /** The four facts to leave with, shown under the title. */
  glance?: { a: string; b: string }[];
  sections: { h: string; p?: string; b?: string[]; t?: { a: string; b: string }[] }[];
  exam?: string[];
  mcqs?: { q: string; o: string[]; a: number; e: string }[];
  saqs?: { q: string; marks: number | null; answer: string }[];
  essays?: { q: string; marks: number | null; answer: string }[];
  whenToSeekHelp?: string[];
  faq?: { q: string; a: string }[];
  related?: string[];
  kind?: string;
  subject?: string;
  model?: string;
  generatedAt?: string;
  reviewed?: boolean;
  /** Open-licence Commons images attached by the publishing pipeline, with creator and licence metadata. */
  visuals?: TopicVisual[];
  /** Our own article, still waiting for its second check. */
  unchecked?: boolean;
  /** The deep exam notes: written once, on request, from what the revision page lacks. */
  deep?: DeepNotes;
}
export interface DeepNotes {
  sections: { h: string; p?: string; b?: string[]; t?: { a: string; b: string }[] }[];
  /** the viva questions as "question — answer" lines (the first version of the deep notes, and what the database checks) */
  exam: string[];
  facts?: string[]; mnemonics?: { n: string; t: string }[];
  vivas?: { q: string; a: string; hot?: boolean; past?: boolean }[];
  mcqs?: { q: string; o: string[]; a: number; e: string; past?: boolean }[];
  cases?: { v: string; qs: { q: string; a: string }[] }[];
  mistakes?: string[]; model?: string; generatedAt?: string; checked?: string;
}
export interface Topic {
  s: string; n: string; c: string; y: number[]; a: string[]; docs: number;
  lead: TopicSnippet | null; sec?: { h: string; b: string[]; u: string; s: string }[]; src: TopicSource[]; sets: TopicSet[]; snip: TopicSnippet[]; imgs: TopicImage[]; qs: TopicQuestion[]; es: TopicEssay[];
  rel: { s: string; n: string }[];
  rx: { id: string; name: string; first: string[] } | null;
  ai: AiPage | null;
}

export const topicPath = (slug: string) => `/topic/${slug}`;

const RECENT = "ompath_recent_topics";
export interface RecentTopic { s: string; n: string }
/** The last few topics this reader opened, kept on the device only (no account needed). */
export function recentTopics(): RecentTopic[] {
  try { const v = JSON.parse(localStorage.getItem(RECENT) ?? "[]"); return Array.isArray(v) ? v.filter((x) => x?.s && x?.n).slice(0, 8) : []; } catch { return []; }
}
export function rememberTopic(s: string, n: string) {
  try { localStorage.setItem(RECENT, JSON.stringify([{ s, n }, ...recentTopics().filter((x) => x.s !== s)].slice(0, 8))); } catch { /* storage blocked */ }
}

let indexPromise: Promise<TopicIndexItem[]> | null = null;
let indexLoadedAt = 0;
let indexRefreshPromise: Promise<void> | null = null;
let aliasPromise: Promise<Record<string, string>> | null = null;

function within<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise,
    new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), ms); }),
  ]).finally(() => clearTimeout(timer!));
}

async function getJson<T>(url: string, ms = 4000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const r = await fetch(url, { signal: controller.signal });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json() as T;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Every topic page: the ones built with the site, plus the ones written since (read live from the database), so a page that was just
 * published shows up in search, in the A-Z list and as a highlighted word in notes without waiting for the next deploy.
 */
export function loadTopicIndex(force = false): Promise<TopicIndexItem[]> {
  // The static catalogue is the fast path. A slow Neon read must never hold a
  // topic page, search box or MCQ revision popup behind a database round-trip.
  if (force || (indexPromise && Date.now() - indexLoadedAt > 5 * 60_000)) {
    indexPromise = null;
    indexRefreshPromise = null;
  }
  if (!indexPromise) {
    // Counted from the start of the request: otherwise every highlighted word on the page asks again until the first copy arrives.
    indexLoadedAt = Date.now();
    let request: Promise<TopicIndexItem[]>;
    request = (async () => {
      const loaded = await getJson<TopicIndexItem[]>("/topics/index.json", 25_000).catch(() => [] as TopicIndexItem[]);
      const built = Array.isArray(loaded) ? loaded : [];

      // Refresh the live catalogue in the background. New Neon-published pages
      // become searchable when this finishes, without delaying the static list.
      if (!indexRefreshPromise) {
        let refresh: Promise<void>;
        refresh = (async () => {
          const live = await within(
            Promise.resolve().then(() =>
              (supabase as unknown as { from: (t: string) => any }).from("topic_pages")
                .select("slug,name,category,updated_at")
                .eq("status", "published")
                .order("updated_at", { ascending: false })
                .limit(1000),
            ),
            1800,
            null as any,
          ).catch(() => null);
          if (!live || live.error || !Array.isArray(live.data)) return;
          const have = new Set(built.map((t) => t.s)), kept = await loadTopicAliases();
          const fresh = (live.data as { slug: string; name: string; category: string | null }[])
            .filter((r) => r.slug && r.name && !have.has(r.slug) && (kept[r.slug] ?? r.slug) === r.slug)
            .map((r): TopicIndexItem => ({
              s: r.slug, n: r.name,
              c: r.category && DOMAIN_STYLE[r.category] ? r.category : "Medicine",
              y: [], d: 0, q: 0, i: 0, a: [], ai: 1,
            }));
          if (indexPromise === request) indexPromise = Promise.resolve([...built, ...fresh]);
        })().catch(() => undefined).finally(() => {
          if (indexRefreshPromise === refresh) indexRefreshPromise = null;
        });
        indexRefreshPromise = refresh;
      }
      return built;
    })().then((list) => {
      indexLoadedAt = Date.now();
      if (!list.length) indexLoadedAt -= 5 * 60_000 - 20_000; // it did not arrive: a later reader may try again after 20 seconds
      return list;
    });
    indexPromise = request;
  }
  return indexPromise;
}
/** A page that has just been written is added to the list at once, for this reader, without waiting for the database round trip. */
export function addToTopicIndex(item: { s: string; n: string; c?: string }) {
  indexLoadedAt = 0;
  void loadTopicIndex(true).then((list) => {
    if (!list.some((t) => t.s === item.s)) list.push({ s: item.s, n: item.n, c: item.c && DOMAIN_STYLE[item.c] ? item.c : "Medicine", y: [], d: 0, q: 0, i: 0, a: [], ai: 1 });
  });
}
export function loadTopicAliases(): Promise<Record<string, string>> {
  aliasPromise ??= getJson<Record<string, string>>("/topics/aliases.json").catch(() => { aliasPromise = null; return {}; });
  return aliasPromise;
}

/** Resolves "odd", "ODD" or "oppositional-defiant-disorder" to the page that exists, or null. */
export async function resolveTopicSlug(input: string): Promise<string | null> {
  let decoded = input;
  try { decoded = decodeURIComponent(input); } catch { /* use the original search text */ }
  const key = decoded.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!key) return null;
  // The alias map and live/static topic index are independent reads; fetch
  // them together so canonical resolution does not add two serial waits.
  const [aliases, index] = await Promise.all([loadTopicAliases(), within(loadTopicIndex(), 4000, [])]); // a slow phone line must not hold the page
  const direct = aliases[key] ?? aliases[key.replace(/-/g, "")];
  const stripRepeatedAcronym = (slug: string) => {
    const parts = slug.split("-");
    const acronym = parts.length > 1 ? parts.slice(0, -1).map((part) => part[0]).join("") : "";
    return acronym && parts[parts.length - 1] === acronym ? parts.slice(0, -1).join("-") : slug;
  };
  // Canonicalize both the typed slug and its explicit alias target. For example,
  // "SLE" may point to a generated "-sle" slug that duplicates the full title.
  const canonical = stripRepeatedAcronym(key);
  const canonicalDirect = direct ? stripRepeatedAcronym(direct) : "";
  if (Array.isArray(index) && canonical !== key && index.some((topic) => topic.s === canonical)) return canonical;
  if (Array.isArray(index) && canonicalDirect && index.some((topic) => topic.s === canonicalDirect)) return canonicalDirect;
  // An explicit alias to an existing canonical slug wins over a redundant
  // generated slug that also happens to appear in the static catalogue.
  if (direct && Array.isArray(index) && index.some((topic) => topic.s === direct)) return direct;
  if (Array.isArray(index) && index.length) {
    const match = matchTopicIndex(decoded, index, 1)[0];
    if (match?.s) return match.s;
  }
  return direct ?? null;
}

export async function loadTopic(slug: string): Promise<Topic | null> {
  try { return await getJson<Topic>(`/topics/${encodeURIComponent(slug)}.json`); } catch { return null; }
}

/** Find an already-published article when no dedicated topic page exists, so Topics AI never duplicates a normal site article. */
export async function findPublishedTopicArticle(input: string): Promise<{ id: string; title: string; slug: string | null; path: string } | null> {
  const words = input.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((word) => word.length >= 3).slice(0, 4);
  if (words.length > 2) {
    const initials = words.slice(0, -1).map((word) => word[0]).join("");
    if (words[words.length - 1] === initials) words.pop();
  }
  if (!words.length) return null;
  try {
    const filter = words.map((word) => `title.ilike.%${word}%`).join(",");
    const { data, error } = await (supabase as any).from("articles")
      .select("id,title,slug")
      .eq("published", true)
      .is("deleted_at", null)
      .eq("password_protected", false)
      .or("scheduled_at.is.null,scheduled_at.lte." + new Date().toISOString())
      .or(filter)
      .limit(40);
    if (error || !Array.isArray(data)) return null;
    const normalized = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const query = normalized(input);
    const ranked = data
      .filter((row: any) => row?.id && row?.title && !/mcq|question bank|past paper|exam paper|quiz bank/i.test(row.title))
      .map((row: any) => {
        const title = normalized(row.title);
        const overlap = words.filter((word) => title.split(" ").includes(word)).length / words.length;
        const score = title === query ? 1 : title.startsWith(query) ? 0.98 : overlap;
        return { row, score };
      })
      .filter((item: any) => item.score >= 0.85)
      .sort((a: any, b: any) => b.score - a.score || a.row.title.length - b.row.title.length);
    const match = ranked[0]?.row;
    return match ? { id: String(match.id), title: String(match.title), slug: match.slug ? String(match.slug) : null, path: buildBlogPath({ id: String(match.id), title: String(match.title), slug: match.slug ? String(match.slug) : undefined }) } : null;
  } catch {
    return null;
  }
}

export function useTopicIndex(): TopicIndexItem[] | null {
  const [items, setItems] = useState<TopicIndexItem[] | null>(null);
  useEffect(() => {
    let on = true, timer: ReturnType<typeof setTimeout>;
    // an empty list means it did not arrive: the page keeps waiting and asks again instead of saying that nothing was found
    const read = (n = 0) => void loadTopicIndex(n > 0).then((i) => { if (!on) return; if (i.length || n >= 4) setItems(i); else timer = setTimeout(() => read(n + 1), 2000 * (n + 1)); });
    read();
    return () => { on = false; clearTimeout(timer); };
  }, []);
  return items;
}

/** Clean the caption of an image from a question bank: "Q15 - humerus specimen with A and B labelled" becomes "Humerus specimen with A and B labelled". */
export function imageCaption(alt: string): string {
  const t = alt.replace(/^Q\d+\s*[-–—:.]\s*/i, "").replace(/\s+/g, " ").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "Image";
}

export const DOMAIN_STYLE: Record<string, { hue: string; label: string }> = {
  Anatomy: { hue: "from-rose-600 to-orange-500", label: "Anatomy" },
  Physiology: { hue: "from-sky-600 to-cyan-500", label: "Physiology" },
  "Biochemistry & genetics": { hue: "from-violet-600 to-fuchsia-500", label: "Biochemistry & genetics" },
  Pharmacology: { hue: "from-emerald-600 to-teal-500", label: "Pharmacology" },
  "Microbiology & immunology": { hue: "from-lime-600 to-emerald-500", label: "Microbiology & immunology" },
  Pathology: { hue: "from-amber-600 to-red-500", label: "Pathology" },
  Psychiatry: { hue: "from-indigo-600 to-blue-500", label: "Psychiatry" },
  Paediatrics: { hue: "from-pink-600 to-rose-500", label: "Paediatrics" },
  "Obstetrics & gynaecology": { hue: "from-fuchsia-600 to-pink-500", label: "Obstetrics & gynaecology" },
  Surgery: { hue: "from-slate-600 to-zinc-500", label: "Surgery" },
  "Public health": { hue: "from-teal-600 to-green-500", label: "Public health" },
  Medicine: { hue: "from-blue-600 to-indigo-500", label: "Medicine" },
};

// ------------------------------------------------------------------------------------------------------------------------------------
// The full page: what the site has (built at deploy time), what AI has already written and saved, and, when neither is enough, asking
// the server to write it now. The reader never waits on a blank screen: the site's own material is shown at once and the rest slots in.

export type TopicPhase = "loading" | "ready" | "writing" | "unavailable" | "failed" | "rejected" | "missing" | "limit" | "busy";
const deslug = (slug: string) => decodeURIComponent(slug).replace(/-/g, " ").replace(/\b([a-z])/g, (m) => m.toUpperCase());
export const slugFromName = (name: string) => name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** A finger or pointer on a link to a topic: its text is asked for before the page opens. */
const warmed = new Set<string>();
if (typeof document !== "undefined") for (const event of ["pointerover", "touchstart", "focusin"]) document.addEventListener(event, (e) => {
  const slug = /^\/topic\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec((e.target as Element | null)?.closest?.("a[href]")?.getAttribute("href") ?? "")?.[1];
  if (!slug || warmed.has(slug) || warmed.size > 40) return;
  warmed.add(slug); // the browser keeps the answer for a minute (Cache-Control in functions/api/site-data.js)
  void fetch(`/api/site-data?topic=${slug}`).catch(() => undefined);
  void import("@/pages/TopicPage").catch(() => undefined);
}, { passive: true, capture: true });

export async function loadStoredPage(slug: string): Promise<AiPage | null> {
  const page = await fetchStoredPage(slug);
  if (page) { void keep(`topic:${slug}`, page); return page; }
  return navigator.onLine === false ? recall<AiPage>(`topic:${slug}`) : null; // opened before, on this phone
}
async function fetchStoredPage(slug: string): Promise<AiPage | null> {
  // The page is the same for everyone, so nobody waits for the sign-in check (5 seconds and more on a slow line).
  if (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && typeof fetch === "function") {
    try {
      const url = `/api/site-data?topic=${encodeURIComponent(slug)}`;
      // index.html asks for the text of a topic page before the app itself has arrived
      const early = (window as unknown as { __early?: { u: string; r: Promise<Response | null> } }).__early;
      if (early) delete (window as unknown as { __early?: unknown }).__early;
      const response = (early?.u === url ? await early.r : null) ?? await fetch(url, { signal: AbortSignal.timeout(6000) });
      const rows = response.ok ? ((await response.json()) as { rows?: { content?: AiPage; reviewed?: boolean }[] }).rows : null;
      if (Array.isArray(rows)) return rows[0]?.content ? { ...rows[0].content, reviewed: Boolean(rows[0].reviewed) } : null;
    } catch { /* the usual way still works */ }
  }
  try {
    // The database RPC returns the public revision page to everyone and adds
    // the nested Deep Exam Notes only when the current account is entitled.
    const { data, error } = await (supabase as unknown as {
      rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: any; error: unknown }>;
    }).rpc("get_topic_page", { p_slug: slug });
    if (error || !data?.content) return null;
    return { ...(data.content as AiPage), reviewed: Boolean(data.reviewed) };
  } catch { return null; }
}

type Ask = { status: "published"; page: AiPage; redirect?: string } | { status: "generating" | "unavailable" | "busy" | "limit" | "failed" | "rejected" };
// pages written but not saved (the publish step was not available) are kept on this device for a day, so the reader is not charged twice
const LOCAL = "ompath_topic_local";
const readLocal = (slug: string): AiPage | null => { try { const m = JSON.parse(localStorage.getItem(LOCAL) ?? "{}") as Record<string, { at: number; page: AiPage }>; const v = m[slug]; return v && Date.now() - v.at < 86_400_000 ? v.page : null; } catch { return null; } };
const writeLocal = (slug: string, page: AiPage) => { try { const m = JSON.parse(localStorage.getItem(LOCAL) ?? "{}") as Record<string, { at: number; page: AiPage }>; const keys = Object.keys(m); if (keys.length > 20) delete m[keys[0]]; m[slug] = { at: Date.now(), page }; localStorage.setItem(LOCAL, JSON.stringify(m)); } catch { /* storage full or blocked */ } };

// a name that turned out not to be medical is remembered on this device for a week, so it is not tried again
const REJ = "ompath_topic_rejected";
const wasRejected = (slug: string) => { try { const m = JSON.parse(localStorage.getItem(REJ) ?? "{}") as Record<string, number>; return Date.now() - (m[slug] ?? 0) < 7 * 86_400_000; } catch { return false; } };
const markRejected = (slug: string) => { try { const m = JSON.parse(localStorage.getItem(REJ) ?? "{}") as Record<string, number>; m[slug] = Date.now(); localStorage.setItem(REJ, JSON.stringify(m)); } catch { /* ignore */ } };
const clearRejected = (slug: string) => { try { const m = JSON.parse(localStorage.getItem(REJ) ?? "{}") as Record<string, number>; delete m[slug]; localStorage.setItem(REJ, JSON.stringify(m)); } catch { /* ignore */ } };

/** Topic-slug redirects are rare and one-way. If the same from→to hop happens twice in one
 *  tab, two slugs are aliasing each other and the tab would bounce forever: stop instead. */
function allowTopicRedirect(from: string, to: string): boolean {
  try {
    const KEY = "ompath_topic_redirect_hops";
    const hops = JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as string[];
    const hop = `${from}>${to}`;
    const seen = hops.filter((h) => h === hop).length;
    sessionStorage.setItem(KEY, JSON.stringify([...hops, hop].slice(-16)));
    return seen < 1;
  } catch {
    return true;
  }
}

async function askServer(slug: string, name: string, category: string, context: string): Promise<Ask> {
  if (wasRejected(slug)) return { status: "rejected" };
  const local = readLocal(slug);
  if (local) return { status: "published", page: local };
  const r = await writeTopicPage({ name, category, context });
  if (r.status === "published") {
    const finalSlug = r.slug || slug;
    const finalName = r.name || name;
    if (!r.saved) writeLocal(finalSlug, r.page);
    addToTopicIndex({ s: finalSlug, n: finalName, c: category || (r.page as { subject?: string }).subject });
    if (finalSlug !== slug) { try { const m = JSON.parse(localStorage.getItem("ompath_topic_alias") ?? "{}") as Record<string, string>; m[slug] = finalSlug; localStorage.setItem("ompath_topic_alias", JSON.stringify(m)); } catch { /* ignore */ } return { status: "published", page: r.page, redirect: finalSlug }; }
    return { status: "published", page: r.page }; }
  if (r.status === "covered") { window.location.replace(addressOf(r.to)); return { status: "generating" }; }
  if (r.status === "rejected") { markRejected(slug); return { status: "rejected" }; }
  if (r.status === "limit") return { status: "limit" };
  if (r.status === "busy") return { status: "busy" };
  if (r.status === "generating") return { status: "generating" };
  return { status: r.status === "bot" || r.status === "paused" ? "unavailable" : "failed" };
}

/**
 * Quietly makes sure a topic has its page: used when Ompath AI has just answered a question about it, so the page is there (and kept for
 * everyone) by the time anyone looks. Does nothing if the page exists, the name is not medical, or the daily limits are used up.
 */
export async function ensureTopicPage(rawName: string): Promise<void> {
  try {
    const name = rawName.trim().replace(/\s+/g, " ");
    if (name.length < 4 || name.length > 60 || name.split(" ").length > 6 || !/^[A-Za-z][A-Za-z0-9 '’()\-,./&]+$/.test(name)) return;
    const slug = slugFromName(name);
    if (slug.length < 4 || (await resolveTopicSlug(slug))) return;
    if (await findPublishedTopicArticle(name)) return;
    const index = await loadTopicIndex();
    if (index.some((t) => t.s === slug)) return;
    if (await loadStoredPage(slug)) return;
    await askServer(slug, name, "", "");
  } catch { /* background work must never show an error */ }
}

const PLAIN_HEADINGS: Record<string, string> = { overview: "Definition and overview", "how it works": "Normal process", regulation: "How the body controls it", "what goes wrong": "Pathogenesis: how it develops", "exam pearls": "Exam approach", "key concepts": "Key ideas" };
/** Our own written article that has the full shape of a page but has not had its second check. Shown with a note that says so, until the checked one replaces it. */
export function draftPage(...pages: (AiPage | null | undefined)[]): AiPage | null {
  const good = pages.filter((p): p is AiPage => Boolean(p && p.medical !== false && p.summary?.length >= 40 && (p.sections ?? []).filter((s) => (s.p?.length ?? 0) > 60 || (s.b?.length ?? 0) > 1 || (s.t?.length ?? 0) > 1).length >= 4));
  const best = good.sort((a, b) => JSON.stringify(b.sections).length - JSON.stringify(a.sections).length)[0];
  if (!best) return null;
  return { ...best, unchecked: best.aiReview?.status !== "passed", sections: best.sections.map((s) => ({ ...s, h: PLAIN_HEADINGS[s.h.trim().toLowerCase()] ?? s.h })) };
}

/** For the quick-read panel: the full write-up for a topic, from storage or written now. Null when it cannot be had. */
export async function pageForPeek(
  slug: string,
  name: string,
  category: string,
  revisionContext?: { question?: string; options?: string[]; correctAnswer?: string; explanation?: string; curriculumUnit?: string; curriculumFact?: string; curriculumTopic?: string; parentTopic?: string; parentEvidence?: string } | null,
): Promise<AiPage | null> {
  const [stored, topic] = await Promise.all([loadStoredPage(slug), loadTopic(slug)]);
  if (isComprehensiveTopicPage(stored)) return stored;
  if (isComprehensiveTopicPage(topic?.ai ?? null)) return topic?.ai ?? null;
  // Build the write-up from the complete topic corpus, not only its short summary:
  // include related MCQs, written questions, source notes and the exact triggering question.
  const siteEvidence = topic ? [
    topic.lead?.t,
    ...(topic.sec ?? []).flatMap((section) => [section.h, ...section.b]),
    ...(topic.snip ?? []).map((snippet) => snippet.t),
    "Related site MCQs:",
    ...(topic.qs ?? []).slice(0, 10).map((q, i) => "Q" + (i + 1) + ": " + q.q + "\nOptions: " + q.o.map((option, j) => String.fromCharCode(65 + j) + ". " + option).join("; ") + "\nAnswer: " + (q.o[q.a] ?? "Not supplied") + "\nRationale: " + q.e),
    "Related site written questions:",
    ...(topic.es ?? []).slice(0, 5).map((q) => q.q + "\nModel-answer extract: " + q.m.slice(0, 350)),
    "Related source material:",
    ...(topic.src ?? []).slice(0, 8).map((source) => source.t),
  ].filter(Boolean).join("\n") : "";
  const triggerEvidence = revisionContext?.question ? [
    "MAIN PARENT TOPIC: " + (revisionContext.parentTopic ?? name),
    "RELATED QUESTIONS AND SOURCE NOTES FROM THE SAME TOPIC BANK:",
    (revisionContext.parentEvidence ?? "No additional source-bank material supplied").slice(0, 2200),
    "EXACT MCQ THAT OPENED THIS REVISION SESSION:",
    revisionContext.question,
    "All answer options: " + (revisionContext.options ?? []).join(" | "),
    "Correct answer: " + (revisionContext.correctAnswer ?? "Not supplied"),
    "Existing explanation: " + (revisionContext.explanation ?? "Not supplied"),
    "Curriculum unit: " + (revisionContext.curriculumUnit ?? category ?? "Infer from the clinical context"),
    "Curriculum must-know: " + (revisionContext.curriculumFact ?? "No exact must-know match supplied"),
    "Curriculum topic tag: " + (revisionContext.curriculumTopic ?? name),
    "Instruction: teach the complete parent topic from foundations through clinical assessment, investigations, management and complications. Nest the tested subtopic under the correct parent-topic section; do not turn it into the whole page. Finish with an Exam connections and related questions section that synthesises the sibling MCQ themes and source notes supplied above.",
  ].join("\n") : "";
  const context = [triggerEvidence, siteEvidence].filter(Boolean).join("\n\n").slice(0, 5500);
  const r = await askServer(slug, name, category || topic?.c || "", context);
  if (r.status === "published") return r.page;
  // A quick preview and the comprehensive revision panel can request the same page
  // at once. If another request owns the writer, wait for its reviewed Neon publish
  // instead of returning a thin preview and leaving the panel stuck on it.
  if (r.status === "generating" || r.status === "busy") {
    for (let poll = 0; poll < 30; poll++) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const status = await topicWriteStatus(slug);
      if (status.status === "published") return status.page;
      if (status.status === "rejected" || status.status === "failed" || status.status === "limit") break;
    }
    const recovered = await loadStoredPage(slug);
    if (isComprehensiveTopicPage(recovered)) return recovered;
  }
  return stored ?? topic?.ai ?? null;
}


/** Everything a topic page needs. `fresh` turns true when the full write-up arrives while the reader is already looking at the page. */
export function useTopicPage(slug: string) {
  const [topic, setTopic] = useState<Topic | null>(null);
  const [page, setPage] = useState<AiPage | null>(null);
  const [phase, setPhase] = useState<TopicPhase>("loading");
  const [fresh, setFresh] = useState(false);
  const [redirectTo, setRedirectTo] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [asking, setAsking] = useState(false);
  // While a page is being written: the headings still to come. Null when nothing unfinished is on the screen.
  const [coming, setComing] = useState<string[] | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  useEffect(() => {
    let on = true;
    setTopic(null); setPage(null); setPhase("loading"); setFresh(false); setRedirectTo(null); setComing(null);
    void (async () => {
      let localAlias: string | null = null;
      try { localAlias = (JSON.parse(localStorage.getItem("ompath_topic_alias") ?? "{}") as Record<string, string>)[slug] ?? null; } catch { /* ignore */ }
      // Canonical published index always outranks a stale per-device alias left by an older duplicate generation.
      // These reads are independent: start the canonical lookup, static
      // topic payload and saved article together instead of serialising three
      // network round-trips before the page can render.
      const resolving = resolveTopicSlug(slug);
      const [t, stored] = await Promise.all([
        loadTopic(slug),
        // the text is shown the moment it arrives; the extras join it afterwards
        loadStoredPage(slug).then((s) => { const p = isComprehensiveTopicPage(s) ? s : draftPage(s); if (on && p) { setPage(p); setPhase("ready"); } return s; }),
      ]);
      if (!on) return;
      // Nothing here waits for the list of all topics (400 KB): on a slow line that alone took longer than the page itself.
      const early = isComprehensiveTopicPage(stored) ? stored : isComprehensiveTopicPage(t?.ai) ? t!.ai : draftPage(stored, t?.ai);
      if (t) setTopic(t);
      if (early) { setPage(early); setPhase("ready"); }
      const target = await resolving;
      if (!on) return;
      if (target && target !== slug && allowTopicRedirect(slug, target)) { setRedirectTo(target); return; }
      if (!target && localAlias && localAlias !== slug && allowTopicRedirect(slug, localAlias)) { setRedirectTo(localAlias); return; }
      setTopic(t);
      // References, images, snippets and question banks are supporting resources.
      // Only a page that passes the same comprehensive gate as the daily workflow is complete.
      const hasSupportingMaterial = Boolean(t?.sec?.length || t?.src?.length || t?.sets?.length || t?.qs?.length || t?.es?.length || t?.imgs?.length || t?.snip?.length);
      if (!stored && !hasSupportingMaterial) {
        const article = await findPublishedTopicArticle(deslug(slug));
        if (!on) return;
        if (article) { setRedirectTo("/blog/" + (article.slug || slugFromName(article.title))); return; }
      }
      const have = isComprehensiveTopicPage(stored) ? stored : isComprehensiveTopicPage(t?.ai) ? t.ai : null;
      if (have) { setPage(have); setPhase("ready"); return; }

      // a symptom or a medicine has its page on the health site already: nothing is written a second time
      if (!stored && !t) {
        const covered = (await import("@/health/covered.js")).coveredBy(deslug(slug));
        if (!on) return;
        if (covered) { window.location.replace(addressOf(covered.to)); return; }
      }

      const draft = draftPage(stored, t?.ai);
      if (draft) setPage(draft);

      // No suitable published page exists: show the quick answer and existing resources while generating.
      const name = t?.n ?? deslug(slug);
      const category = t?.c ?? "";
      const context = t ? [t.lead?.t, ...(t.sec ?? []).flatMap((s) => [s.h, ...s.b]), ...t.snip.map((s) => s.t)].filter(Boolean).join("\n") : "";
      // Switch to the useful waiting screen before the synchronous generation request starts.
      // Otherwise a slow provider leaves the reader staring at the initial loading skeleton.
      setPhase("writing");
      setAsking(true);
      try {
      // The finished blocks are read from the server while the rest is written, so nobody waits for the whole page.
      const show = (p?: PartialPage) => {
        if (!p || (draft && p.sections.length < draft.sections.length)) return;
        setPage(p); setComing(p.coming ?? []);
      };
      let waiting = true;
      const watch = async () => {
        await new Promise((r) => setTimeout(r, 3000));
        while (waiting && on) {
          const s = await topicWriteStatus(slug);
          if (waiting && on && s.status === "generating") show(s.partial);
          await new Promise((r) => setTimeout(r, 2500));
        }
      };
      for (let i = 0; i < 1 && on; i++) {
        void watch();
        const res = await askServer(slug, name, category, context).finally(() => { waiting = false; });
        if (!on) return;
        if (res.status === "published" && res.redirect) { setRedirectTo(res.redirect); return; }
        if (res.status === "published") { setComing(null); setPage(res.page); setPhase("ready"); setFresh(Boolean(t)); return; }
        if (res.status === "generating" || res.status === "busy") {
          // Poll the Neon-backed publication status; never POST another generation request
          // while the first writer may still be running.
          setPhase("writing");
          for (let poll = 0; poll < 30 && on; poll++) {
            await new Promise((r) => setTimeout(r, 3000));
            if (!on) return;
            const status = await topicWriteStatus(slug);
            if (status.status === "generating") show(status.partial);
            if (status.status === "published") {
              setComing(null);
              setPage(status.page);
              setPhase("ready");
              setFresh(Boolean(t));
              void loadTopicIndex(true);
              return;
            }
            if (status.status === "rejected") {
              setPhase(t ? "ready" : "rejected");
              return;
            }
            if (status.status === "failed") break;
          }
          if (!on) return;
          const recovered = await loadStoredPage(slug);
          if (recovered) {
            setComing(null);
            setPage(recovered);
            setPhase("ready");
            setFresh(Boolean(t));
            void loadTopicIndex(true);
          } else setPhase(t ? "ready" : "busy");
          return;
        }
        if (res.status === "limit") { setPhase("limit"); return; }
        if (res.status === "rejected") { setPhase(t ? "ready" : "rejected"); return; }
        setPhase(t ? "ready" : res.status === "unavailable" ? "unavailable" : "failed");
        if (t) setFresh(false);
        return;
      }
      setPhase(t ? "ready" : "failed");
      } finally { if (on) setAsking(false); }
    })();
    return () => { on = false; };
  }, [slug, attempt]);

  const retry = useCallback(() => { clearRejected(slug); clearAiWriteCooldown(); setAttempt((a) => a + 1); }, [slug]);
  const writing = asking;
  return { topic, page, phase, fresh, redirectTo, retry, writing, coming, name: topic?.n ?? (page as { title?: string } | null)?.title ?? deslug(slug) };
}

/**
 * Writes the deep exam notes for a topic, once. The writer is shown the revision page, so it adds what is missing and does not repeat it; the notes are
 * saved with the page and every later reader gets them without any AI call. Returns the notes, or why it failed.
 */
export async function writeDeepNotes(slug: string, name: string, category: string, base: AiPage, past: string[] = []): Promise<{ deep: DeepNotes } | { error: "busy" | "failed" | "bot" }> {
  if (looksLikeBot()) return { error: "bot" };
  try {
    const digest = { summary: base.summary, subject: base.subject, sections: base.sections.map((x) => ({ h: x.h, p: x.p, b: (x.b ?? []).slice(0, 4) })), exam: base.exam ?? [] };
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return { error: "failed" };
    const r = await fetch("/api/topic-write", {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ mode: "deep", slug, name, category, base: digest, past: past.slice(0, 12) }),
    });
    const j = (await r.json().catch(() => null)) as { status?: string; deep?: DeepNotes; saved?: boolean } | null;
    if (j?.status === "published" && j.deep && j.saved === true) {
      return { deep: j.deep };
    }
    return { error: r.status === 429 || r.status === 402 || r.status === 503 || j?.status === "busy" || j?.status === "limit" ? "busy" : "failed" };
  } catch { return { error: "failed" }; }
}
