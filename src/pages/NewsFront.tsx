import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, PenLine } from "lucide-react";
import { LeadStory, NewsRow, NewsTile } from "@/components/news/NewsCard";
import SectionTabs from "@/components/news/SectionTabs";
import StoryCoverArt from "@/components/StoryCoverArt";
import { supabase } from "@/integrations/supabase/client";
import { NEWS_CATEGORY, SECTIONS, useNews, type SectionKey } from "@/lib/news";
import { SITE_URL, buildStoryPath, updateMetaTags } from "@/lib/seo";
import { authorFromTags } from "@/lib/storyAuthor";
import { isGeneratedThumb } from "@/lib/storyShare";

type Story = { id: string; title: string; slug: string | null; cover_image_url: string | null; meta_description: string | null; reading_time_minutes: number | null; tags: string[] | null };

function SectionHead({ title, to, link, note }: { title: string; to: string; link: string; note?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 border-t-2 border-foreground pt-3">
      <div><h2 className="font-serif text-2xl font-bold">{title}</h2>{note && <p className="mt-0.5 text-base text-muted-foreground">{note}</p>}</div>
      <Link to={to} className="inline-flex shrink-0 items-center gap-0.5 text-base font-bold text-primary hover:underline">{link}<ChevronRight className="h-4 w-4" aria-hidden /></Link>
    </div>
  );
}

function StudentStories() {
  const [list, setList] = useState<Story[]>([]);
  useEffect(() => {
    supabase.from("stories").select("id,title,slug,cover_image_url,meta_description,reading_time_minutes,tags").neq("category", NEWS_CATEGORY).eq("published", true).is("deleted_at", null).order("created_at", { ascending: false }).limit(4)
      .then(({ data }) => setList((data ?? []) as unknown as Story[]), () => undefined);
  }, []);
  if (!list.length) return null;
  return (
    <section className="mt-14 bg-[hsl(var(--ink))] py-10 text-white sm:py-12">
      <div className="mx-auto max-w-6xl px-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h2 className="font-serif text-2xl font-bold sm:text-3xl">Student stories</h2><p className="mt-1 text-base text-white/75">First-hand experiences from the wards, the exams and the years in between.</p></div>
          <Link to="/stories?write=1" className="inline-flex items-center gap-2 rounded-full bg-[hsl(var(--highlight))] px-5 py-2.5 font-bold text-[hsl(var(--ink))] hover:opacity-90"><PenLine className="h-4 w-4" aria-hidden /> Share your story</Link>
        </div>
        <div className="mt-7 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {list.map((s) => (
            <Link key={s.id} to={buildStoryPath(s)} className="group block">
              {s.cover_image_url && !isGeneratedThumb(s.cover_image_url) ? <img src={s.cover_image_url} alt="" loading="lazy" className="aspect-[3/2] w-full rounded-lg object-cover" /> : <StoryCoverArt title={s.title} className="aspect-[3/2] w-full rounded-lg" />}
              <h3 className="mt-3 font-serif text-lg font-bold leading-snug group-hover:underline">{s.title}</h3>
              <p className="mt-1 text-sm text-white/70">{authorFromTags(s.tags)?.name ?? "A student"}{s.reading_time_minutes ? ` · ${s.reading_time_minutes} min read` : ""}</p>
            </Link>
          ))}
        </div>
        <Link to="/stories" className="mt-7 inline-flex items-center gap-0.5 font-bold text-white underline-offset-4 hover:underline">All student stories<ChevronRight className="h-4 w-4" aria-hidden /></Link>
      </div>
    </section>
  );
}

/** The front page of the news: health news first, then study and career guides, then students' own stories. */
export default function NewsFront() {
  const news = useNews(60);
  useEffect(() => {
    updateMetaTags({ title: "Health news for Kenya and the world | OmpathStudy", description: "Outbreaks, health policy and medical training in Kenya, Africa and the world, explained in plain language for students and the public. Plus stories written by medical students.", url: `${SITE_URL}/news`, type: "website" });
  }, []);
  const { lead, side, sections } = useMemo(() => {
    const all = news ?? [];
    const current = all.filter((n) => n.info.section !== "training" && n.info.section !== "health");
    const lead = current.find((n) => n.info.section === "kenya" && Date.now() - Date.parse(n.created_at) < 3 * 86_400_000) ?? current[0] ?? all[0];
    const side = all.filter((n) => n !== lead).slice(0, 4);
    const shown = new Set([lead, ...side]);
    const sections = (Object.keys(SECTIONS) as SectionKey[]).map((key) => {
      const own = all.filter((n) => n.info.section === key);
      const rest = own.filter((n) => !shown.has(n));
      // a section keeps its place on the page even when its newest report is already at the top
      return { key, list: rest.slice(0, 3) };
    }).filter((s) => s.list.length);
    return { lead, side, sections };
  }, [news]);

  return (
    <>
      <div className="mx-auto max-w-6xl px-5 pb-2 pt-6 sm:pt-8">
        <SectionTabs title="Health news" />
        {news === null ? (
          <div className="grid gap-8 lg:grid-cols-[1.45fr_1fr]"><div className="aspect-[16/10] animate-pulse rounded-xl bg-muted" /><div className="space-y-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-muted" />)}</div></div>
        ) : lead ? (
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[1.45fr_1fr]">
            <LeadStory item={lead} />
            <div className="divide-y divide-border border-t border-border lg:-mt-4 lg:border-t-0">{side.map((n) => <NewsRow key={n.id} item={n} />)}</div>
          </div>
        ) : null}
        {sections.map((s) => (
          <section key={s.key} className="mt-12">
            <SectionHead title={SECTIONS[s.key]} to={`/news?section=${s.key}`} link="See all" note={s.key === "training" ? "Schools, entry, internship and careers" : s.key === "health" ? "Common conditions explained: signs, treatment and prevention" : undefined} />
            <div className={s.list.length === 1 ? "" : `grid gap-x-7 gap-y-9 sm:grid-cols-2 ${s.list.length === 2 ? "" : "lg:grid-cols-3"}`}>
              {s.list.length === 1 ? <NewsRow item={s.list[0]} summary /> : s.list.map((n) => <NewsTile key={n.id} item={n} />)}
            </div>
          </section>
        ))}
      </div>
      <StudentStories />
    </>
  );
}
