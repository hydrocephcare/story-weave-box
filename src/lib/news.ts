// Health reports and guides on the stories site. They share the stories table; see api/_lib/newsHtml.js for how they are written down.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { DESK_CATEGORIES, KISWAHILI_CATEGORY, KISWAHILI_GROUPS, NEWS_CATEGORY, QUESTIONS_CATEGORY, QUESTION_GROUPS, SECTIONS, readNewsTags } from "../../api/_lib/newsHtml.js";
import { PLACES, REGIONS as REGION_NAMES, placeNamed, placesIn, regionsIn } from "@/lib/world.js";

export { DESK_CATEGORIES, KISWAHILI_CATEGORY, KISWAHILI_GROUPS, NEWS_CATEGORY, QUESTIONS_CATEGORY, QUESTION_GROUPS, SECTIONS };
/** For a list of student stories: leaves out everything the health desk writes. */
export const NOT_STORIES = `(${DESK_CATEGORIES.map((c) => `"${c}"`).join(",")})`;
export const REGIONS = REGION_NAMES as Record<string, string>;
export type SectionKey = "kenya" | "africa" | "world" | "health" | "training";
export type NewsRow = { id: string; title: string; slug: string; content?: string; category: string; created_at: string; cover_image_url: string | null; meta_title?: string | null; meta_description: string | null; reading_time_minutes: number | null; tags: string[] | null };
export type NewsInfo = { section: SectionKey | "question"; group: string; about: string; event: string; of?: string; updated: string; key: string[]; sources: { name: string; url: string }[]; pictures: { url: string; caption: string; credit: string; page: string }[]; topics: string[]; auto: boolean };
export type News = NewsRow & { info: NewsInfo };

export const newsPath = (n: { slug: string; category?: string | null }) => `/${n.category === QUESTIONS_CATEGORY ? "questions" : n.category === KISWAHILI_CATEGORY ? "maswali" : "news"}/${n.slug}`;
export const isNews = (row: { category?: string | null }) => row.category === NEWS_CATEGORY;
export const newsDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** "3 hours ago" for the first day, then the date. */
export function newsAge(iso: string, now = Date.now()) {
  const h = Math.floor((now - Date.parse(iso)) / 3_600_000);
  if (h < 0 || h >= 24) return newsDate(iso);
  if (h < 1) { const m = Math.floor((now - Date.parse(iso)) / 60_000); return m < 2 ? "Just published" : `${m} minutes ago`; }
  return h === 1 ? "1 hour ago" : `${h} hours ago`;
}

const read = (rows: NewsRow[]): News[] => rows.flatMap((r) => { const info = readNewsTags(r.tags) as NewsInfo | null; return info ? [{ ...r, info }] : []; });
const LIST = "id,title,slug,category,created_at,cover_image_url,meta_description,reading_time_minutes,tags";
// Local preview only: the first articles are shown before they are put on the live site. This branch is not part of the built site.
const preview = async (): Promise<NewsRow[]> => (import.meta.env.DEV ? ((await import("@/data/newsLaunch.json")).default as unknown as NewsRow[]) : []);

export async function loadNews(limit = 200, category = NEWS_CATEGORY): Promise<News[]> {
  const [live, local] = await Promise.all([
    supabase.from("stories").select(LIST).eq("category", category).eq("published", true).is("deleted_at", null).order("created_at", { ascending: false }).limit(limit).then(({ data }) => (data ?? []) as unknown as NewsRow[], () => [] as NewsRow[]),
    category === NEWS_CATEGORY ? preview() : [],
  ]);
  const have = new Set(live.map((r) => r.slug));
  return read([...live, ...local.filter((r) => !have.has(r.slug))]).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, limit);
}

/** The country a report is about: the first one its title names. A guide is for readers everywhere, so it has none. */
export const placeOf = (n: Pick<News, "title" | "info">): string => (n.info.section === "kenya" ? "Kenya" : ["africa", "world"].includes(n.info.section) ? placesIn(n.title)[0]?.name ?? "" : "");
/** Is this report about a place: a country, or one of the regions? Every country its title names counts. */
export function isFrom(n: Pick<News, "title" | "info">, place: string) {
  if (!["kenya", "africa", "world"].includes(n.info.section)) return false;
  if (place in REGIONS) return regionsIn(n.title).includes(place) || (place === "africa" && n.info.section !== "world");
  return placeOf(n) === place || placesIn(n.title).some((p) => p.name === place);
}
/** The word shown on a report: its country, or else its section. */
export const labelOf = (n: Pick<News, "title" | "info"> & { category?: string }) => placeOf(n) || (n.category === KISWAHILI_CATEGORY ? (KISWAHILI_GROUPS as Record<string, string>)[n.info.group] ?? "Maswali ya afya" : n.info.section === "question" ? (QUESTION_GROUPS as Record<string, string>)[n.info.group] ?? "Health questions" : n.info.section === "training" ? "Careers" : SECTIONS[n.info.section]);

const newestFirst = (rows: News[]) => [...new Map(rows.map((r) => [r.id, r])).values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
export const PAGE = 60;
export type View = { section?: string; place?: string };

/** The request that finds a place: any of its words in the title. The answer is checked again word by word, because "Oman" also stands in "woman". */
function askFor(place: string) {
  const words = place in REGIONS ? [REGIONS[place], ...PLACES.filter((p) => p.region === place).map((p) => p.words[0])] : placeNamed(place)?.words ?? [];
  const tags = place === "africa" ? ["kenya", "africa"] : place === "Kenya" ? ["kenya"] : [];
  return [...words.map((w) => `title.ilike.*${w.replace(/[^\p{L} -]/gu, "*")}*`), ...tags.map((t) => `tags.cs.{"section:${t}"}`)].join(",");
}
/** One page of reports, newest first, and the time from which the next page goes on (empty at the end). */
export async function loadFeed({ section, place }: View = {}, before = ""): Promise<{ list: News[]; next: string }> {
  let q = supabase.from("stories").select(LIST).eq("category", NEWS_CATEGORY).eq("published", true).is("deleted_at", null);
  if (section) q = q.contains("tags", [`section:${section}`]);
  else if (place) q = q.or(askFor(place));
  if (before) q = q.lt("created_at", before);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(PAGE);
  if (error) throw error;
  const rows = (data ?? []) as unknown as NewsRow[];
  return { list: newestFirst(read(rows)).filter((n) => !place || isFrom(n, place)), next: rows.length < PAGE ? "" : rows[rows.length - 1].created_at };
}

/** The reports of a view, page after page. `more` asks for the next page. */
export function useFeed(section = "", place = "") {
  const key = `${section}|${place}`;
  const [state, setState] = useState<{ key: string; list: News[] | null; next: string; failed: boolean }>({ key, list: null, next: "", failed: false });
  const busy = useRef(""), current = useRef(key);
  current.current = key;
  const fetchPage = useCallback(async (before: string) => {
    busy.current = key;
    try {
      const got = await loadFeed({ section, place }, before);
      if (current.current === key) setState((s) => ({ key, list: newestFirst([...(before && s.key === key && s.list ? s.list : []), ...got.list]), next: got.next, failed: false }));
    } catch {
      if (current.current === key) setState((s) => ({ key, list: s.key === key ? s.list ?? [] : [], next: before, failed: true }));
    } finally { if (busy.current === key) busy.current = ""; }
  }, [key, section, place]);
  useEffect(() => { void fetchPage(""); }, [fetchPage]);
  const mine = state.key === key, next = mine ? state.next : "", failed = mine && state.failed;
  const more = useCallback(() => { if (busy.current !== key) void fetchPage(next); }, [fetchPage, next, key]);
  return { list: mine ? state.list : null, end: !next && !failed, failed, more };
}

/** One report, asked for once in a visit. A link that is pointed at or touched loads its report before the click, so the next page opens at once. */
const reports = new Map<string, Promise<News | null>>();
export function loadReport(slug: string): Promise<News | null> {
  const have = reports.get(slug); if (have) return have;
  const got = fetchReport(slug); reports.set(slug, got);
  void got.then((r) => { if (!r) reports.delete(slug); }, () => reports.delete(slug));
  if (reports.size > 40) reports.delete(reports.keys().next().value as string);
  return got;
}
/** What the lists on this visit already know about a report: its title, summary and picture, to show while the text comes. */
export const knownReport = (slug: string): News | undefined => { for (const k of kept.values()) { const n = k.list?.find((x) => x.slug === slug); if (n) return n; } return undefined; };
if (typeof document !== "undefined") for (const event of ["pointerover", "touchstart", "focusin"]) document.addEventListener(event, (e) => {
  const link = (e.target as Element | null)?.closest?.("a[href]"), slug = link && /^\/(?:news|questions|maswali)\/([a-z0-9-]+)$/.exec(link.getAttribute("href") ?? "")?.[1];
  if (slug) void loadReport(slug).catch(() => undefined);
}, { passive: true, capture: true });

async function fetchReport(slug: string): Promise<News | null> {
  const { data } = await supabase.from("stories").select(`${LIST},content,meta_title`).eq("slug", slug).eq("published", true).is("deleted_at", null).maybeSingle().then((r) => r, () => ({ data: null }));
  return read(data ? [data as unknown as NewsRow] : (await preview()).filter((r) => r.slug === slug))[0] ?? null;
}

/** The same answer in the other language, when there is one: from English to Kiswahili or back. */
export async function loadTwin(slug: string, of = ""): Promise<string> {
  const q = supabase.from("stories").select("slug").eq("published", true).is("deleted_at", null);
  const { data } = await (of ? q.eq("category", QUESTIONS_CATEGORY).eq("slug", of) : q.eq("category", KISWAHILI_CATEGORY).contains("tags", [`of:${slug}`])).limit(1).then((r) => r, () => ({ data: null }));
  const found = (data as { slug: string }[] | null)?.[0]?.slug;
  return found ? `/${of ? "questions" : "maswali"}/${found}` : "";
}

type Kept = { at: number; limit: number; list: News[] | null; asked: Promise<News[]> };
/** The lists of this visit, one for each kind. A page that needs fewer items than are here waits for nothing. */
const kept = new Map<string, Kept>();
const FRESH = 5 * 60_000;
function newsOnce(limit: number, category: string): Kept {
  const have = kept.get(category);
  if (have && have.limit >= limit && Date.now() - have.at < FRESH) return have;
  const next: Kept = { at: Date.now(), limit, list: null, asked: loadNews(limit, category) };
  void next.asked.then((l) => { next.list = l; if (!l.length) kept.delete(category); }, () => kept.delete(category));
  kept.set(category, next);
  return next;
}
export function useNews(limit = 200, category = NEWS_CATEGORY) {
  const [news, setNews] = useState<News[] | null>(() => kept.get(category)?.list?.slice(0, limit) ?? null);
  useEffect(() => {
    let on = true, timer = 0;
    // an empty answer nearly always means that the request failed: it is asked for once more before the page says that there is nothing
    const ask = (again: boolean) => void newsOnce(limit, category).asked.catch(() => [] as News[]).then((n) => { if (!on) return; if (n.length || !again) setNews((old) => (n.length ? n.slice(0, limit) : old ?? [])); else timer = window.setTimeout(() => ask(false), 2500); });
    ask(true);
    return () => { on = false; window.clearTimeout(timer); };
  }, [limit, category]);
  return news;
}
