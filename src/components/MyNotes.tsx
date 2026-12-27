import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { getBookmarks, getProgress, type BookmarkRow, type ResourceProgress } from "@/lib/study";
import { supabase } from "@/integrations/supabase/client";
import { buildBlogPath } from "@/lib/store";
import { Skeleton } from "@/components/ui/skeleton";
import PictureRow from "@/components/PictureRow";
import { usePictures, type Picture } from "@/lib/pictures";
import TopicRevisionAction from "@/components/TopicRevisionAction";

type ArticleSummary = { id: string; title: string; slug: string | null; category: string; unit_id?: string | null; updated_at: string | null; created_at: string };

const STATUS: Record<string, string> = { in_progress: "In progress", revisit: "To revisit", difficult: "Difficult" };

function ResourceList({ items, byId, empty, pictureOf }: { pictureOf: (id: string) => Picture | null; items: { resource_id: string; status?: string }[]; byId: Map<string, ArticleSummary>; empty: string }) {
  const known = items.filter((p) => byId.has(p.resource_id)).slice(0, 12);
  if (!known.length) return <p className="mt-2 text-[15px] text-muted-foreground">{empty}</p>;
  return (
    <div className="mt-1">
      {known.map((p, i) => {
        const a = byId.get(p.resource_id)!;
        return <PictureRow key={`${p.resource_id}-${i}`} to={buildBlogPath(a)} title={a.title} picture={pictureOf(a.id)} iconFrom={a.category} detail={[a.category, p.status && STATUS[p.status]].filter(Boolean).join(" · ")} />;
      })}
    </div>
  );
}

/** The notes a student has started or saved, the topics they miss, and the units they have not opened. Part of /dashboard. */
export default function MyNotes() {
  const { user, loading: authLoading } = useAuth();
  const pictures = usePictures("article");
  const pictureOf = (id: string) => pictures?.(id) ?? null;
  const [progress, setProgress] = useState<ResourceProgress[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRow[]>([]);
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [weakAreas, setWeakAreas] = useState<{ label: string; wrong: number; total: number }[]>([]);
  const [unvisitedUnits, setUnvisitedUnits] = useState<{ name: string; slug: string; year: number }[]>([]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(false);
    (async () => {
      try {
        const [p, b] = await Promise.all([
          getProgress(user?.id || null),
          getBookmarks(user?.id || null),
        ]);
        // Study controls currently only run on articles (see StudyControls
        // usage), so restricting to resource_type "article" here keeps the
        // stat counts and the visible lists below in sync. Widen this once
        // flashcards/MCQs/exams grow their own progress rows.
        const articleProgress = p.filter((x) => x.resource_type === "article");
        const articleBookmarks = b.filter((x) => x.resource_type === "article");
        const ids = [...new Set([...articleProgress, ...articleBookmarks].map((x) => x.resource_id))];
        let rows: ArticleSummary[] = [];
        if (ids.length) {
          const { data } = await supabase
            .from("articles")
            .select("id,title,slug,category,unit_id,updated_at,created_at")
            .in("id", ids)
            .eq("published", true);
          rows = (data || []) as ArticleSummary[];
        }
        if (!alive) return;
        setProgress(articleProgress);
        setBookmarks(articleBookmarks);
        setArticles(rows);
        if (user) {
          const db = supabase as any;
          const [{ data: attempts }, { data: profile }] = await Promise.all([
            db.from("article_answer_attempts").select("category,topic_label,is_correct").eq("user_id", user.id).order("attempted_at", { ascending: false }).limit(500),
            db.from("profiles").select("study_year").eq("user_id", user.id).maybeSingle(),
          ]);
          const areas = new Map<string, { wrong: number; total: number }>();
          for (const attempt of attempts || []) {
            const label = attempt.topic_label || attempt.category || "Uncategorised";
            const item = areas.get(label) || { wrong: 0, total: 0 };
            item.total += 1; if (!attempt.is_correct) item.wrong += 1; areas.set(label, item);
          }
          setWeakAreas([...areas.entries()].filter(([, x]) => x.wrong > 0).sort((x, y) => (y[1].wrong / y[1].total) - (x[1].wrong / x[1].total)).slice(0, 6).map(([label, x]) => ({ label, ...x })));
          if (profile?.study_year) {
            const { data: yearRow } = await db.from("academic_years").select("id,year_number").eq("year_number", profile.study_year).maybeSingle();
            if (yearRow) {
              const { data: unitRows } = await db.from("units").select("id,name,slug").eq("academic_year_id", yearRow.id).eq("published", true).order("display_order");
              const visitedUnitIds = new Set(rows.map(x => x.unit_id).filter(Boolean));
              setUnvisitedUnits((unitRows || []).filter((x: any) => !visitedUnitIds.has(x.id)).slice(0, 8).map((x: any) => ({ ...x, year: profile.study_year })));
            }
          }
        }
        setLoading(false);
      } catch {
        if (alive) { setError(true); setLoading(false); }
      }
    })();
    return () => { alive = false; };
  }, [user?.id]);

  const byId = useMemo(() => new Map(articles.map((a) => [a.id, a])), [articles]);
  const ongoing = progress.filter((p) => p.status === "in_progress" || p.status === "revisit" || p.status === "difficult");
  const saved = bookmarks;

  if (authLoading || loading) return <div className="grid gap-10 md:grid-cols-2"><Skeleton className="h-56 w-full" /><Skeleton className="h-56 w-full" /></div>;
  if (error) return <p className="text-[15px] text-muted-foreground">Your notes could not be loaded. Refresh the page to try again.</p>;

  return (
    <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
      <section>
        <h2 className="font-serif text-2xl font-bold">Continue studying</h2>
        <ResourceList items={ongoing} byId={byId} pictureOf={pictureOf} empty="Notes you mark as in progress, difficult or to revisit are kept here." />
      </section>
      <section>
        <h2 className="font-serif text-2xl font-bold">Saved notes</h2>
        <ResourceList items={saved} byId={byId} pictureOf={pictureOf} empty="Press Save on any note and it is kept here." />
      </section>
      {user && <section>
        <h2 className="font-serif text-2xl font-bold">Topics to revise more</h2>
        {weakAreas.length ? <ul className="mt-1">{weakAreas.map((x) => (
          <li key={x.label} className="border-b border-border py-3">
            <Link to={`/search?q=${encodeURIComponent(x.label)}`} className="flex items-baseline justify-between gap-3 hover:text-primary"><span className="text-[15px] font-semibold">{x.label}</span><span className="shrink-0 text-[13px] text-muted-foreground">{x.wrong} of {x.total} wrong</span></Link>
            <TopicRevisionAction question={"Revise " + x.label + " comprehensively because I have missed questions on it."} category={x.label} compact />
          </li>
        ))}</ul> : <p className="mt-2 text-[15px] text-muted-foreground">Topics you get wrong in the questions under a note are listed here.</p>}
      </section>}
      {user && <section>
        <h2 className="font-serif text-2xl font-bold">Units you have not opened</h2>
        {unvisitedUnits.length ? <ul className="mt-1">{unvisitedUnits.map((x) => <li key={x.slug}><Link to={`/year/${x.year}/unit/${x.slug}`} className="block border-b border-border py-3 text-[15px] font-semibold hover:text-primary">{x.name}</Link></li>)}</ul>
          : <p className="mt-2 text-[15px] text-muted-foreground">None left for your year. <Link to="/account" className="font-semibold text-primary hover:underline">Check your year</Link></p>}
      </section>}
    </div>
  );
}
