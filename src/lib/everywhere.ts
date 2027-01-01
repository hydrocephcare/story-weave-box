// The rest of the site in one search: health news, answered questions, symptoms, conditions, medicines and open opportunities.
import { supabase } from "@/integrations/supabase/client";
import { NEWS_CATEGORY, QUESTIONS_CATEGORY, newsAge, newsPath } from "@/lib/news";
import type { SiteHit } from "@/lib/siteSearch";
import { loadOpen } from "@/next/data";
import { kindOf, nextStep, pathOf, shortDate } from "@/next/rules.js";

const has = (text: string, terms: string[]) => { const t = text.toLowerCase(); return terms.every((w) => t.includes(w)); };
const score = (title: string, q: string, terms: string[], base: number) => { const t = title.toLowerCase(); return base + (t.startsWith(q) ? 30 : t.includes(q) ? 22 : has(t, terms) ? 14 : 0) - Math.min(title.length, 120) / 120; };
type Row = { id: string; title: string; slug: string; category: string; created_at: string; meta_description: string | null };

/** News and answers whose title or summary has the words; those that say it in the title come first. */
async function written(q: string, terms: string[]): Promise<SiteHit[]> {
  const word = [...terms].sort((a, b) => b.length - a.length)[0]?.replace(/[^\p{L}\p{N} -]/gu, " ").trim(); if (!word) return [];
  const ask = (category: string) => supabase.from("stories").select("id,title,slug,category,created_at,meta_description").eq("category", category).eq("published", true).is("deleted_at", null).or(`title.ilike.*${word}*,meta_description.ilike.*${word}*`).order("created_at", { ascending: false }).limit(60).then(({ data }) => (data ?? []) as unknown as Row[], () => [] as Row[]);
  const rows = (await Promise.all([ask(NEWS_CATEGORY), ask(QUESTIONS_CATEGORY)])).flat();
  return rows.filter((r) => has(`${r.title} ${r.meta_description ?? ""}`, terms)).map((r) => {
    const news = r.category === NEWS_CATEGORY, days = (Date.now() - Date.parse(r.created_at)) / 86_400_000;
    return { key: `story-${r.id}`, group: news ? "Health news" as const : "Health questions" as const, title: r.title, subtitle: news ? newsAge(r.created_at) : r.meta_description ?? "", href: newsPath(r), kind: "story", score: score(r.title, q, terms, 42) + (news && days < 14 ? 6 : 0) };
  });
}
/** Calls and events that are still open. */
async function open(q: string, terms: string[]): Promise<SiteHit[]> {
  const list = await loadOpen().catch(() => []);
  return list.filter((o) => has(`${o.title} ${o.summary} ${o.organiser} ${o.place} ${kindOf(o.kind).one} ${kindOf(o.kind).many} ${(o.topics ?? []).join(" ")}`, terms)).map((o) => { const s = nextStep(o); return { key: `open-${o.slug}`, group: "Events and opportunities" as const, title: o.title, subtitle: [kindOf(o.kind).one, s ? `${s.label} ${shortDate(s.date)}` : ""].filter(Boolean).join(" · "), href: pathOf(o), kind: "open", score: score(o.title, q, terms, 36) }; });
}
/** Pages for a reader who feels ill. The lists are long, so they are fetched only when somebody searches. */
async function health(query: string): Promise<SiteHit[]> {
  const { findPages } = await import("@/lib/healthFind");
  return findPages(query).filter((h) => h.kind !== "Page").map((h, i) => ({ key: `health-${h.to}`, group: "Symptoms, conditions and medicines" as const, title: h.name, subtitle: [h.kind, h.about].filter(Boolean).join(". ").slice(0, 150), href: h.to, kind: "health", score: 64 - i * 4 }));
}
const nothing = () => [] as SiteHit[];
export const everywhere = async (query: string, terms: string[]): Promise<SiteHit[]> => { const q = query.trim().toLowerCase(); return (await Promise.all([written(q, terms).catch(nothing), open(q, terms).catch(nothing), health(query).catch(nothing)])).flat(); };
