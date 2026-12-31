// Topic pages are generated, clinically reviewed and persisted by the Neon-backed server route.
import { supabase } from "@/integrations/supabase/client";
import { slugOf, validName } from "../../supabase/functions/_shared/topicAi.js";
import type { AiPage } from "@/lib/topics";
import { parseQuery, streamAnswer, type Retrieval } from "@/lib/ompathAi";

export type TopicChoices = {
  level: "year1" | "year2" | "year3" | "year4" | "year5" | "year6";
  angles: string[];
  setting: "tropical" | "general";
  depth: "quick" | "full";
};

export type WriteResult =
  | { status: "published"; page: AiPage & { subject?: string }; saved: boolean; slug?: string; name?: string }
  | { status: "generating"; partial?: PartialPage }
  | { status: "covered"; to: string }
  | { status: "rejected" | "failed" | "busy" | "limit" | "bot" | "paused" };

/** The blocks of a page that are already written, and the headings still to come. */
export type PartialPage = AiPage & { coming?: string[] };

const DAY_KEY = "ompath_topic_writes";
const PER_VISITOR_PER_DAY = 40;
const AI_PAUSED = "ompath_ai_paused";

export const aiPaused = () => {
  try { return Date.now() - Number(localStorage.getItem(AI_PAUSED) ?? 0) < 3_600_000; }
  catch { return false; }
};

// After a hard writer failure, spare every later topic page for a few minutes:
// one failed attempt is enough noise; the "Try again" button clears this at once.
const FAIL_AT = "ompath_ai_fail_at";
const FAIL_COOLDOWN_MS = 5 * 60_000;
const writeCoolingDown = () => {
  try { return Date.now() - Number(localStorage.getItem(FAIL_AT) ?? 0) < FAIL_COOLDOWN_MS; }
  catch { return false; }
};
const noteAiWriteFailure = () => { try { localStorage.setItem(FAIL_AT, String(Date.now())); } catch { /* storage blocked */ } };
/** Clears the post-failure cool-down, so an explicit retry can run at any time. */
export const clearAiWriteCooldown = () => { try { localStorage.removeItem(FAIL_AT); } catch { /* storage blocked */ } };

export const looksLikeBot = () =>
  typeof navigator === "undefined"
  || /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp/i.test(navigator.userAgent)
  || (navigator as Navigator & { webdriver?: boolean }).webdriver === true;

const today = () => new Date().toISOString().slice(0, 10);
function writesToday(): number {
  try {
    const value = JSON.parse(localStorage.getItem(DAY_KEY) ?? "null");
    return value?.day === today() ? Number(value.n) || 0 : 0;
  } catch { return 0; }
}
function countWrite() {
  try { localStorage.setItem(DAY_KEY, JSON.stringify({ day: today(), n: writesToday() + 1 })); }
  catch { /* storage blocked */ }
}

async function viaServer(
  name: string,
  category: string,
  context: string,
  choices?: TopicChoices,
  keepSlug?: boolean,
  signal?: AbortSignal,
): Promise<
  | { status: "published"; page: AiPage & { subject?: string }; saved: boolean; slug?: string; name?: string }
  | { status: "covered"; to: string }
  | { status: "rejected" | "busy" | "generating" | "limit" | "failed" }
  | null
> {
  try {
    // The app's auth adapter is Neon Auth (via the Supabase compatibility export).
    // Its supported session API is getSession(); getJWTToken is not part of the
    // Neon client contract and silently returned undefined, blocking every write.
    let token: string | null = null;
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (!sessionError) token = session?.access_token || null;
    } catch {
      // An unavailable guest session must not block public medical topic search.
    }
    if (token && token.split(".").length !== 3) return null;

    const response = await fetch("/api/ai?task=topic", {
      method: "POST",
      signal: signal ?? AbortSignal.timeout(160000),
      headers: {
        "Content-Type": "application/json",
        apikey: "sb_publishable_HdlAHkp2wXjRCYqWLnPckw_dOUcjEVP",
        ...(token ? {
          authorization: `Bearer ${token}`,
          "x-neon-authorization": `Bearer ${token}`,
        } : {}),
      },
      body: JSON.stringify({ task: "topic", name, category, context: context.slice(0, 3000), choices, keepSlug }),
    });

    if (response.status === 401) return null;
    if (response.status === 402) return { status: "limit" };
    if (response.status === 202) return { status: "generating" };

    const result = await response.json().catch(() => null) as {
      status?: string;
      page?: AiPage & { subject?: string };
      saved?: boolean;
      to?: string;
      slug?: string;
      name?: string;
    } | null;

    // Known application answers win over the status code.
    if (result?.status === "published" && result.page) {
      return {
        status: "published",
        page: result.page,
        saved: result.saved === true,
        slug: result.slug,
        name: result.name,
      };
    }
    if (result?.status === "covered" && result.to) return { status: "covered", to: result.to };
    if (result?.status === "generating") return { status: "generating" };
    if (result?.status === "rejected") return { status: "rejected" };
    if (result?.status === "limit") return { status: "limit" };
    if (result?.status === "busy") return { status: "busy" };
    if (result?.status === "failed") return { status: "failed" };

    // A 404 whose body is not JSON is the platform's "no such route" page (a broken
    // deployment), not an application answer: fail fast so the reader gets a retry
    // instead of a status poll against a dead endpoint every three seconds.
    if (!result && response.status === 404) return { status: "failed" };
    // 429 and 503 mean "later" even without a body. Any other failure without a
    // known application status is a crash, not a queue: fail fast instead of
    // starting a status poll that cannot succeed.
    if (response.status === 429 || response.status === 503) return { status: "busy" };
    return { status: "failed" };
  } catch {
    return null;
  }
}

export async function writeTopicPage({
  name, category, context, choices, keepSlug, signal,
}: {
  name: string;
  category: string;
  context: string;
  choices?: TopicChoices;
  keepSlug?: boolean;
  signal?: AbortSignal;
}): Promise<WriteResult> {
  if (!validName(name)) return { status: "failed" };
  if (looksLikeBot()) return { status: "bot" };
  if (writeCoolingDown()) return { status: "paused" };
  if (writesToday() >= PER_VISITOR_PER_DAY) return { status: "limit" };

  const result = await viaServer(name, category, context, choices, keepSlug, signal);
  if (!result) return { status: "busy" };
  if (result.status !== "published") {
    if (result.status === "failed") noteAiWriteFailure();
    return result;
  }
  clearAiWriteCooldown();
  if (!result.saved) return { status: "failed" };

  countWrite();
  return {
    status: "published",
    page: result.page,
    saved: true,
    slug: result.slug || slugOf(name),
    name: result.name || name,
  };
}

// Per-slug count of consecutive "missing" publication-status answers.
const statusMisses = new Map<string, number>();

/** Read publication state without submitting another generation request. */
export async function topicWriteStatus(slug: string): Promise<WriteResult> {
  // Consecutive "missing" answers per slug, so a page nobody is writing stops
  // being polled after two tries (see the "missing" branch below).
  try {
    const response = await fetch("/api/ai?task=topic", {
      method: "POST",
      signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "status", slug }),
      cache: "no-store",
    });
    const result = await response.json().catch(() => null) as {
      status?: string; page?: AiPage & { subject?: string }; saved?: boolean; slug?: string; name?: string; partial?: PartialPage;
    } | null;
    if (result?.status === "published" && result.page && result.saved) {
      statusMisses.delete(slug);
      return { status: "published", page: result.page, saved: true, slug: result.slug, name: result.name };
    }
    if (result?.status === "generating" || response.status === 202) {
      statusMisses.delete(slug);
      return result?.partial?.sections?.length ? { status: "generating", partial: result.partial } : { status: "generating" };
    }
    if (result?.status === "rejected") {
      statusMisses.delete(slug);
      return { status: "rejected" };
    }
    if (result?.status === "failed") {
      statusMisses.delete(slug);
      return { status: "failed" };
    }
    if (result?.status === "missing") {
      // "missing" means no topic_pages row exists: nobody is writing this page.
      // Tolerate one such answer (a claim can arrive a beat late) and stop on the
      // second, instead of polling an endpoint that can never publish anything.
      const misses = (statusMisses.get(slug) ?? 0) + 1;
      statusMisses.set(slug, misses);
      return { status: misses >= 2 ? "failed" : "generating" };
    }
    statusMisses.delete(slug);
    if (result?.status === "busy" || response.status === 503) return { status: "busy" };
    // Anything else — including a non-JSON 404 from a missing route — is not a
    // "still working" answer: stop instead of hammering it.
    return { status: "failed" };
  } catch {
    return { status: "busy" };
  }
}

/** Shared Ompath AI text helper used by Friend Zone to generate its clearly labelled AI questions. */
export async function askOmpathAi(prompt: string, history = "", topic = "", unit = ""): Promise<string> {
  const question = [prompt, topic ? `Topic: ${topic}` : "", unit ? `Unit: ${unit}` : ""].filter(Boolean).join("\n\n");
  // Some callers embed the exact published note text in their prompt. Mark only those
  // requests as grounded; generic AI-generated games and guides remain general guidance.
  const embeddedNotes = /(?:PUBLISHED NOTE CONTENT:|SOURCE NOTE EXTRACT:|SOURCE NOTES:)\s*[\s\S]{100,}/i.test(question);
  const retrieval: Retrieval = { parsed: parseQuery(question), hits: [], passages: [], grounded: embeddedNotes };
  const prior = history.trim() ? [{ role: "user" as const, content: history.trim().slice(0, 1800) }] : [];
  return streamAnswer({ question, history: prior, retrieval }, { onText: () => undefined });
}
