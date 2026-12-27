// Health reports and guides on the stories site. They share the stories table; see api/_lib/newsHtml.js for how they are written down.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { NEWS_CATEGORY, SECTIONS, readNewsTags } from "../../api/_lib/newsHtml.js";

export { NEWS_CATEGORY, SECTIONS };
export type SectionKey = "kenya" | "africa" | "world" | "health" | "training";
export type NewsRow = { id: string; title: string; slug: string; content?: string; category: string; created_at: string; cover_image_url: string | null; meta_title?: string | null; meta_description: string | null; reading_time_minutes: number | null; tags: string[] | null };
export type NewsInfo = { section: SectionKey; event: string; updated: string; key: string[]; sources: { name: string; url: string }[]; pictures: { url: string; caption: string; credit: string; page: string }[]; topics: string[]; auto: boolean };
export type News = NewsRow & { info: NewsInfo };

export const newsPath = (n: { slug: string }) => `/news/${n.slug}`;
export const isNews = (row: { category?: string | null }) => row.category === NEWS_CATEGORY;
export const newsDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** "3 hours ago" for the first day, then the date. */
export function newsAge(iso: string, now = Date.now()) {
  const h = Math.floor((now - Date.parse(iso)) / 3_600_000);
  if (h < 0 || h >= 24) return newsDate(iso);
  return h < 1 ? "Just published" : h === 1 ? "1 hour ago" : `${h} hours ago`;
}

const read = (rows: NewsRow[]): News[] => rows.flatMap((r) => { const info = readNewsTags(r.tags) as NewsInfo | null; return info ? [{ ...r, info }] : []; });
const LIST = "id,title,slug,category,created_at,cover_image_url,meta_description,reading_time_minutes,tags";
// Local preview only: the first articles are shown before they are put on the live site. This branch is not part of the built site.
const preview = async (): Promise<NewsRow[]> => (import.meta.env.DEV ? ((await import("@/data/newsLaunch.json")).default as unknown as NewsRow[]) : []);

export async function loadNews(limit = 200): Promise<News[]> {
  const [live, local] = await Promise.all([
    supabase.from("stories").select(LIST).eq("category", NEWS_CATEGORY).eq("published", true).is("deleted_at", null).order("created_at", { ascending: false }).limit(limit).then(({ data }) => (data ?? []) as unknown as NewsRow[], () => [] as NewsRow[]),
    preview(),
  ]);
  const have = new Set(live.map((r) => r.slug));
  return read([...live, ...local.filter((r) => !have.has(r.slug))]).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, limit);
}

export async function loadReport(slug: string): Promise<News | null> {
  const { data } = await supabase.from("stories").select(`${LIST},content,meta_title`).eq("slug", slug).eq("published", true).is("deleted_at", null).maybeSingle().then((r) => r, () => ({ data: null }));
  return read(data ? [data as unknown as NewsRow] : (await preview()).filter((r) => r.slug === slug))[0] ?? null;
}

export function useNews(limit?: number) {
  const [news, setNews] = useState<News[] | null>(null);
  useEffect(() => { let on = true; void loadNews(limit).then((n) => { if (on) setNews(n); }); return () => { on = false; }; }, [limit]);
  return news;
}
