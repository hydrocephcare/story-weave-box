import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, FileText, Layers, ListChecks, Sparkles } from "lucide-react";
import { isPublicMcqSet } from "@/lib/content-policy";
import { supabase } from "@/integrations/supabase/client";
import { buildBlogPath, getCategoryDisplayName, getYearFromCategory } from "@/lib/store";
import { STATIC_NOTES } from "@/data/staticNotes";
import { topicPath } from "@/lib/topics";
import { cn } from "@/lib/utils";

type Kind = "Note" | "Past paper" | "Topic" | "Blog" | "MCQ bank";
interface Row {
  key: string; title: string; to: string; kind: Kind; year: number | null;
  unit: string; at: number; image: string | null; group?: string;
}
let dbMemo: { promise: Promise<Row[]>; expiresAt: number } | null = null;

function loadDb(): Promise<Row[]> {
  if (dbMemo && dbMemo.expiresAt > Date.now()) return dbMemo.promise;
  const promise = (async () => {
    const [articles, topics, mcqs] = await Promise.all([
      Promise.resolve((supabase as any).from("articles").select("id,title,slug,category,created_at,updated_at,featured_image,og_image_url,content_type").eq("published", true).is("deleted_at", null).order("updated_at", { ascending: false }).limit(60)).catch(() => ({ data: null })),
      Promise.resolve((supabase as any).from("topic_pages").select("slug,name,category,updated_at").eq("status", "published").order("updated_at", { ascending: false }).limit(24)).catch(() => ({ data: null })),
      Promise.resolve((supabase as any).from("mcq_sets").select("id,title,slug,category,created_at,updated_at,featured_image,og_image_url,source_type,exam_year,owner_id").eq("published", true).is("deleted_at", null).order("updated_at", { ascending: false }).limit(60)).catch(() => ({ data: null })),
    ]);
    const rows: Row[] = [];
    for (const r of (articles.data ?? []) as any[]) {
      const yearLabel = getYearFromCategory(r.category);
      const kind: Kind = /past paper|cat\\b|exam/i.test(r.title) ? "Past paper" : /^notes?$/i.test(String(r.content_type || "")) ? "Note" : "Blog";
      rows.push({ key: `a:${r.id}`, title: r.title, to: buildBlogPath(r), kind, year: yearLabel ? Number(yearLabel.slice(5)) : null, unit: getCategoryDisplayName(r.category), at: Date.parse(r.updated_at || r.created_at), image: r.featured_image || r.og_image_url || null });
    }
    for (const r of (topics.data ?? []) as any[]) rows.push({ key: `t:${r.slug}`, title: r.name, to: topicPath(r.slug), kind: "Topic", year: null, unit: r.category || "Medicine", at: Date.parse(r.updated_at), image: null });
    for (const r of (mcqs.data ?? []) as any[]) {
      if (!isPublicMcqSet(r)) continue;
      const yearLabel = getYearFromCategory(r.category);
      rows.push({ key: `m:${r.id}`, title: r.title, to: `/mcqs/${(r.slug || "").trim() || r.id}`, kind: "MCQ bank", year: yearLabel ? Number(yearLabel.slice(5)) : null, unit: getCategoryDisplayName(r.category), at: Date.parse(r.updated_at || r.created_at), image: r.featured_image || r.og_image_url || null, group: `${r.category}:${r.source_type || "default"}:${r.exam_year || "undated"}:${r.owner_id || "public"}` });
    }
    const mcqVersions = new Map<string, Row>();
    for (const row of rows.filter((r) => r.kind === "MCQ bank").sort((a, b) => b.at - a.at)) {
      const key = `${row.year || 0}:${row.group || `${row.unit}:${row.title.toLowerCase().replace(/\\s+/g, " ").trim()}`}`;
      if (!mcqVersions.has(key)) mcqVersions.set(key, row);
    }
    const visibleRows = [...rows.filter((r) => r.kind !== "MCQ bank"), ...mcqVersions.values()];
    return visibleRows.filter((r) => Number.isFinite(r.at));
  })().catch(() => []);
  dbMemo = { promise, expiresAt: Date.now() + 30_000 };
  return promise;
}

const ago = (at: number) => {
  const midnight = (t: number) => { const x = new Date(t); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const d = Math.round((midnight(Date.now()) - midnight(at)) / 86_400_000);
  if (d <= 0) return "Today";
  if (d === 1) return "Yesterday";
  if (d < 7) return `${d} days ago`;
  return new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};
const ICON: Record<Kind, typeof BookOpen> = { Note: BookOpen, "Past paper": FileText, Topic: Layers, Blog: BookOpen, "MCQ bank": ListChecks };
const tone: Record<Kind, string> = {
  Note: "from-sky-950 via-blue-900 to-indigo-950",
  "Past paper": "from-amber-950 via-orange-900 to-rose-950",
  Topic: "from-emerald-950 via-teal-900 to-cyan-950",
  Blog: "from-violet-950 via-purple-900 to-fuchsia-950",
  "MCQ bank": "from-slate-950 via-indigo-900 to-blue-950",
};

function ResourceImage({ row, featured = false }: { row: Row; featured?: boolean }) {
  const Icon = ICON[row.kind];
  return (
    <div className={cn("relative aspect-[16/9] w-full overflow-hidden bg-muted", featured && "sm:aspect-[16/10]")}>
      {row.image ? (
        <img src={row.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.045]" />
      ) : (
        <div className={cn("absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br p-4 text-white", tone[row.kind])}>
          <div className="absolute -right-8 -top-10 h-36 w-36 rounded-full border border-white/10" />
          <div className="absolute -bottom-16 -left-8 h-40 w-40 rounded-full border border-white/10" />
          <div className="relative grid h-12 w-12 place-items-center rounded-2xl border border-white/20 bg-white/10 shadow-lg backdrop-blur-sm">
            <Icon className="h-6 w-6" aria-hidden />
          </div>
          <span className="relative max-w-[90%] text-center text-xs font-bold uppercase tracking-[0.18em] text-white/80">{row.unit || row.kind}</span>
          {featured && <span className="relative line-clamp-2 max-w-[90%] text-center font-serif text-lg font-bold sm:text-xl">{row.title}</span>}
          <Sparkles className="absolute right-4 top-4 h-4 w-4 text-white/45" aria-hidden />
        </div>
      )}
      <span className="absolute left-3 top-3 rounded-full border border-white/20 bg-black/55 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white backdrop-blur-sm">{row.kind}</span>
    </div>
  );
}

/** A responsive visual feed: all-years on the guest homepage, filtered to the selected academic year otherwise. */
export default function RecentlyPublished({ year, limit = 8, className, directNavigation = false }: { year?: number; limit?: number; className?: string; directNavigation?: boolean }) {
  const [db, setDb] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void loadDb().then((r) => { if (active) setDb(r); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const rows = useMemo(() => {
    const own: Row[] = STATIC_NOTES.map((n, i) => ({
      key: `s:${n.slug}`, title: n.title, to: `/notes/${n.slug}`,
      kind: n.paper ? "Past paper" as const : "Note" as const, year: n.year, unit: n.unit,
      at: Date.parse(n.updated) + i * 1000, image: null,
    })).filter((r) => Number.isFinite(r.at));
    return [...own, ...db]
      .filter((r) => year ? r.year === year : true)
      .sort((a, b) => b.at - a.at)
      .filter((r, i, all) => all.findIndex((o) => o.to === r.to) === i)
      .slice(0, limit);
  }, [db, year, limit]);

  const allCount = db.length;
  if (loading) return <section aria-label="Recently published" className={cn("mx-auto max-w-6xl px-5", className)}><div className="h-7 w-56 animate-pulse rounded bg-muted" /><div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[16/11] animate-pulse rounded-xl bg-muted/50" />)}</div></section>;
  if (!rows.length) return null;

  const featured = rows[0];
  const rest = rows.slice(1);
  const CardLink = ({ row, featured: isFeatured = false }: { row: Row; featured?: boolean }) => {
    const content = (
      <>
        <ResourceImage row={row} featured={isFeatured} />
        <div className="flex min-w-0 flex-1 flex-col p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="truncate font-semibold">{row.year ? `Year ${row.year} · ${row.unit}` : row.unit}</span>
            <span className="shrink-0">{ago(row.at)}</span>
          </div>
          <h3 className={cn("mt-1.5 line-clamp-2 font-semibold leading-snug text-foreground transition-colors group-hover:text-primary", isFeatured ? "text-lg sm:text-xl" : "text-sm sm:text-[15px]")}>{row.title}</h3>
          {isFeatured && <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary">Open resource <ArrowRight className="h-3.5 w-3.5" /></span>}
        </div>
      </>
    );
    const cls = cn("group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary", isFeatured && "sm:grid sm:grid-cols-2");
    return directNavigation ? <a href={row.to} data-no-peek className={cls}>{content}</a> : <Link to={row.to} className={cls}>{content}</Link>;
  };

  return (
    <section aria-label="Recently published" className={cn("mx-auto max-w-6xl px-5", className)}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{year ? "Selected academic year" : "Fresh across OmpathStudy"}</p>
          <h2 className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">{year ? `New in Year ${year}` : "Latest published resources"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{year ? `Recently added learning materials for Year ${year}` : "Notes, MCQ banks, past papers and topics — all in one place."}</p>
        </div>
        <Link to={year ? `/recent?year=${year}` : "/recent"} className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-primary hover:underline">View all <ArrowRight className="h-4 w-4" aria-hidden /></Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <div className="col-span-2 min-w-0 lg:col-span-2"><CardLink row={featured} featured /></div>
        {rest.map((row) => <CardLink key={row.key} row={row} />)}
      </div>
      {allCount > rows.length && <p className="mt-3 text-right text-xs text-muted-foreground">Showing the {rows.length} most recent items in this view</p>}
    </section>
  );
}
