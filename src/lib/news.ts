// Health reports and guides on the stories site. They share the stories table; see api/_lib/newsHtml.js for how they are written down.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { DESK_CATEGORIES, KISWAHILI_CATEGORY, KISWAHILI_GROUPS, NEWS_CATEGORY, QUESTIONS_CATEGORY, QUESTION_GROUPS, SECTIONS, readNewsTags } from "../../api/_lib/newsHtml.js";

export { DESK_CATEGORIES, KISWAHILI_CATEGORY, KISWAHILI_GROUPS, NEWS_CATEGORY, QUESTIONS_CATEGORY, QUESTION_GROUPS, SECTIONS };
/** For a list of student stories: leaves out everything the health desk writes. */
export const NOT_STORIES = `(${DESK_CATEGORIES.map((c) => `"${c}"`).join(",")})`;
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

const PLACES = "Kenya|Uganda|Tanzania|Rwanda|Burundi|South Sudan|Sudan|Ethiopia|Somalia|DR Congo|Ghana|Nigeria|Malawi|Zambia|Zimbabwe|Mozambique|South Africa|Madagascar|Cameroon|Senegal|Sierra Leone|Liberia|Guinea|Mali|Chad|Egypt|Morocco|India|China|Pakistan|Bangladesh|Germany|Gaza|Yemen|Brazil|United States".split("|");
/** The country a report is about, when its title names one. South Sudan comes before Sudan. */
export const placeOf = (n: Pick<News, "title" | "info">) => (n.info.section === "kenya" ? "Kenya" : ["africa", "world"].includes(n.info.section) ? PLACES.find((p) => p !== "Kenya" && new RegExp(`\\b${p}\\b`).test(n.title)) ?? "" : "");
/** The word shown on a report: its country, or else its section. */
export const labelOf = (n: Pick<News, "title" | "info"> & { category?: string }) => placeOf(n) || (n.category === KISWAHILI_CATEGORY ? (KISWAHILI_GROUPS as Record<string, string>)[n.info.group] ?? "Maswali ya afya" : n.info.section === "question" ? (QUESTION_GROUPS as Record<string, string>)[n.info.group] ?? "Health questions" : n.info.section === "training" ? "Careers" : SECTIONS[n.info.section]);

const newestFirst = (rows: News[]) => [...new Map(rows.map((r) => [r.id, r])).values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
export const PAGE = 18;

/** One page of reports, newest first. The tag is a section or the name of a country. */
export async function loadFeed(tag = "", before = ""): Promise<News[]> {
  let q = supabase.from("stories").select(LIST).eq("category", NEWS_CATEGORY).eq("published", true).is("deleted_at", null);
  if (tag) q = tag in SECTIONS ? q.contains("tags", [`section:${tag}`]) : q.ilike("title", `%${tag.replace(/[^A-Za-z ]/g, "")}%`);
  if (before) q = q.lt("created_at", before);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(PAGE);
  if (error) throw error;
  return newestFirst(read((data ?? []) as unknown as NewsRow[]));
}

/** The reports of a tag, page after page. `more` asks for the next page. */
export function useFeed(tag: string) {
  const [state, setState] = useState<{ tag: string; list: News[] | null; end: boolean; failed: boolean }>({ tag, list: null, end: false, failed: false });
  const busy = useRef(false);
  const current = useRef(tag);
  current.current = tag;
  const fetchPage = useCallback(async (before: string) => {
    busy.current = true;
    try {
      const got = await loadFeed(tag, before);
      if (current.current === tag) setState((s) => ({ tag, list: newestFirst([...(before && s.list ? s.list : []), ...got]), end: got.length < PAGE, failed: false }));
    } catch {
      if (current.current === tag) setState((s) => ({ ...s, tag, list: s.tag === tag ? s.list ?? [] : [], failed: true }));
    } finally { if (current.current === tag) busy.current = false; }
  }, [tag]);
  useEffect(() => { void fetchPage(""); }, [fetchPage]);
  const list = state.tag === tag ? state.list : null;
  const last = list?.[list.length - 1]?.created_at ?? "";
  const more = useCallback(() => { if (!busy.current) void fetchPage(last); }, [fetchPage, last]);
  return { list, end: state.end, failed: state.failed, more };
}

export async function loadReport(slug: string): Promise<News | null> {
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

export function useNews(limit?: number, category = NEWS_CATEGORY) {
  const [news, setNews] = useState<News[] | null>(null);
  useEffect(() => { let on = true; void loadNews(limit, category).then((n) => { if (on) setNews(n); }); return () => { on = false; }; }, [limit, category]);
  return news;
}
