import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, ClipboardList, FileQuestion, Layers, Sparkles, Stethoscope } from "lucide-react";
import { isPublicMcqSet, hasEssayContent } from "@/lib/content-policy";
import { supabase } from "@/integrations/supabase/client";
import { buildBlogPath, buildMcqPath, getCategoryDisplayName, getYearFromCategory } from "@/lib/store";
import { buildStoryPath } from "@/lib/seo";
import { STATIC_NOTES } from "@/data/staticNotes";
import { topicPath } from "@/lib/topics";
import { cn } from "@/lib/utils";

type Kind = "Study note" | "MCQ bank" | "Flashcards" | "Past paper" | "Essay / SAQ" | "Topic guide" | "Clinical case" | "Student story" | "OSCE";
interface Row { key: string; title: string; to: string; kind: Kind; year: number | null; unit: string; at: number; image?: string | null; description?: string | null }
const DAY = 86400000;
let dbMemo: { promise: Promise<Row[]>; expiresAt: number } | null = null;
const yearNumber = (category?: string | null, academicYear?: number | null) => {
  if (academicYear && academicYear >= 1 && academicYear <= 6) return academicYear;
  const y = getYearFromCategory(category || "");
  return y ? Number(y.slice(5)) : null;
};
const timestamp = (value?: string | null) => value ? Date.parse(value) : 0;
const imageOf = (...values: (string | null | undefined)[]) => values.find((v) => typeof v === "string" && /^https?:\/\//i.test(v.trim()))?.trim() || null;

function artwork(row: Pick<Row, "title" | "kind" | "unit">) {
  const seed = row.title.split("").reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const hue = seed % 360;
  const safe = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] || c));
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="405" viewBox="0 0 720 405"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="hsl(' + hue + ' 48% 25%)"/><stop offset="1" stop-color="hsl(' + ((hue + 48) % 360) + ' 58% 13%)"/></linearGradient><pattern id="p" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0V34" fill="none" stroke="#fff" stroke-opacity=".07"/></pattern></defs><rect width="720" height="405" fill="url(#g)"/><rect width="720" height="405" fill="url(#p)"/><circle cx="610" cy="84" r="118" fill="#fff" opacity=".055"/><circle cx="650" cy="315" r="178" fill="#fff" opacity=".04"/><path d="M500 95h90m-45-45v90M540 250h105m-52-52v105" stroke="#fff" stroke-opacity=".18" stroke-width="3" stroke-linecap="round"/><rect x="44" y="46" width="8" height="42" rx="4" fill="#b9e3d2"/><text x="70" y="72" fill="#d6f3e8" font-family="Arial,sans-serif" font-size="18" font-weight="700" letter-spacing="3">' + safe(row.kind.toUpperCase()) + '</text><text x="48" y="250" fill="#fff" font-family="Arial,sans-serif" font-size="34" font-weight="700">' + safe(row.title.slice(0, 58)) + '</text><text x="50" y="294" fill="#fff" fill-opacity=".72" font-family="Arial,sans-serif" font-size="18">' + safe(row.unit.slice(0, 44)) + '</text><text x="50" y="355" fill="#fff" fill-opacity=".55" font-family="Arial,sans-serif" font-size="13" letter-spacing="3">OMPATHSTUDY · LEARN · PRACTISE · REMEMBER</text></svg>';
  return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
}

function loadDb(): Promise<Row[]> {
  if (dbMemo && dbMemo.expiresAt > Date.now()) return dbMemo.promise;
  const promise = (async () => {
    const from = (table: string, columns: string, order = "created_at") =>
      (supabase as any).from(table).select(columns).eq("published", true).is("deleted_at", null).order(order, { ascending: false }).limit(60).then((r: any) => r.data ?? []).catch(() => []);
    const [articles, mcqs, flashcards, papers, essays, topics, stories, cases] = await Promise.all([
      from("articles", "id,title,slug,category,created_at,featured_image,og_image_url,meta_description,content_type"),
      from("mcq_sets", "id,title,slug,category,created_at,updated_at,featured_image,og_image_url,meta_description,content_type"),
      from("flashcard_sets", "id,title,slug,category,created_at,updated_at,featured_image,og_image_url,meta_description"),
      from("full_papers", "id,title,slug,category,academic_year,created_at,meta_description"),
      from("essays", "id,title,slug,category,created_at,updated_at,og_image_url,meta_description,short_answer_questions,long_answer_questions"),
      (supabase as any).from("topic_pages").select("slug,name,category,created_at,updated_at").eq("status", "published").order("updated_at", { ascending: false }).limit(60).then((r: any) => r.data ?? []).catch(() => []),
      from("stories", "id,title,slug,category,created_at,cover_image_url,featured_image,og_image_url,meta_description"),
      (supabase as any).from("ai_cases").select("id,title,rotation,created_at,status").eq("status", "published").order("created_at", { ascending: false }).limit(40).then((r: any) => r.data ?? []).catch(() => []),
    ]);
    const rows: Row[] = [];
    for (const r of articles as any[]) {
      const kind: Kind = /osce|clinical station/i.test(r.title + " " + (r.content_type || "")) ? "OSCE" : /past paper|\bCAT\b|examination paper/i.test(r.title) ? "Past paper" : "Study note";
      rows.push({ key: "a:" + r.id, title: r.title, to: buildBlogPath(r), kind, year: yearNumber(r.category), unit: getCategoryDisplayName(r.category || "Medicine"), at: timestamp(r.created_at), image: imageOf(r.featured_image, r.og_image_url), description: r.meta_description });
    }
    for (const r of mcqs as any[]) {
      if (!isPublicMcqSet(r)) continue;
      rows.push({ key: "m:" + r.id, title: r.title, to: buildMcqPath(r), kind: "MCQ bank", year: yearNumber(r.category), unit: getCategoryDisplayName(r.category || "Medicine"), at: timestamp(r.created_at), image: imageOf(r.featured_image, r.og_image_url), description: r.meta_description });
    }
    for (const r of flashcards as any[]) rows.push({ key: "f:" + r.id, title: r.title, to: "/flashcards/" + (r.slug || r.id), kind: "Flashcards", year: yearNumber(r.category), unit: getCategoryDisplayName(r.category || "Medicine"), at: timestamp(r.created_at), image: imageOf(r.featured_image, r.og_image_url), description: r.meta_description });
    for (const r of papers as any[]) rows.push({ key: "p:" + r.id, title: r.title, to: "/papers/" + r.slug, kind: "Past paper", year: yearNumber(r.category, Number(r.academic_year) || null), unit: getCategoryDisplayName(r.category || "Past papers"), at: timestamp(r.created_at), description: r.meta_description });
    for (const r of essays as any[]) {
      if (!hasEssayContent(r)) continue;
      rows.push({ key: "e:" + r.id, title: r.title, to: "/essays/" + (r.slug || r.id), kind: "Essay / SAQ", year: yearNumber(r.category), unit: getCategoryDisplayName(r.category || "Written revision"), at: timestamp(r.created_at), image: imageOf(r.og_image_url), description: r.meta_description });
    }
    for (const r of topics as any[]) rows.push({ key: "t:" + r.slug, title: r.name, to: topicPath(r.slug), kind: "Topic guide", year: yearNumber(r.category), unit: r.category || "Clinical medicine", at: timestamp(r.updated_at || r.created_at) });
    for (const r of stories as any[]) rows.push({ key: "s:" + r.id, title: r.title, to: buildStoryPath(r), kind: "Student story", year: yearNumber(r.category), unit: getCategoryDisplayName(r.category || "Student life"), at: timestamp(r.created_at), image: imageOf(r.cover_image_url, r.featured_image, r.og_image_url), description: r.meta_description });
    for (const r of cases as any[]) rows.push({ key: "c:" + r.id, title: r.title, to: "/clinical/case/" + r.id, kind: "Clinical case", year: yearNumber(r.rotation), unit: r.rotation || "Clinical practice", at: timestamp(r.created_at) });
    const staticRows: Row[] = STATIC_NOTES.map((n, i) => ({
      key: "static:" + n.slug, title: n.title, to: "/notes/" + n.slug,
      kind: n.paper ? "Past paper" : "Study note", year: n.year, unit: n.unit,
      at: timestamp(n.updated) + i, image: null,
    }));
    const clinicalReleases: Row[] = [
      { key: "release:imed-osce-2019", title: "Internal Medicine OSCEs 2019", to: "/clinical/osce-2019", kind: "OSCE", year: 4, unit: "Internal Medicine · OSCEs", at: timestamp("2026-10-21T14:25:23Z") },
      { key: "release:imed-osce-stations", title: "Internal Medicine picture stations", to: "/clinical/osce-stations", kind: "OSCE", year: 4, unit: "Internal Medicine · Clinical images", at: timestamp("2026-10-21T13:04:27Z") },
    ];
    return [...rows, ...staticRows, ...clinicalReleases].filter((r) => r.title && r.to && r.at > 0);
  })();
  dbMemo = { promise, expiresAt: Date.now() + 45000 };
  return promise;
}

const ago = (at: number) => {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return days + " days ago";
  return new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};
const kindStyle: Record<Kind, { icon: typeof BookOpen }> = {
  "Study note": { icon: BookOpen }, "MCQ bank": { icon: FileQuestion }, "Flashcards": { icon: Layers },
  "Past paper": { icon: ClipboardList }, "Essay / SAQ": { icon: BookOpen }, "Topic guide": { icon: Stethoscope },
  "Clinical case": { icon: Stethoscope }, "Student story": { icon: BookOpen }, "OSCE": { icon: Stethoscope },
};

export default function RecentlyPublished({ year, limit = 12, className, directNavigation = false }: { year?: number; limit?: number; className?: string; directNavigation?: boolean }) {
  const [db, setDb] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let on = true;
    void loadDb().then((r) => { if (on) setDb(r); }).catch(() => { if (on) setDb([]); }).finally(() => { if (on) setLoading(false); });
    return () => { on = false; };
  }, []);
  const rows = useMemo(() => db.filter((r) => !year || r.year === year).sort((a, b) => b.at - a.at)
    .filter((r, i, all) => all.findIndex((o) => o.to === r.to) === i).slice(0, limit), [db, year, limit]);
  const scroll = (direction: -1 | 1) => track.current?.scrollBy({ left: direction * Math.max(280, (track.current?.clientWidth || 360) * 0.78), behavior: "smooth" });
  const href = year ? "/recent?year=" + year : "/recent";
  if (loading) return <section aria-label="Latest published" className={cn("mx-auto max-w-6xl", className)}><div className="h-8 w-64 animate-pulse rounded bg-muted" /><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[5/4] animate-pulse rounded-2xl bg-muted/60" />)}</div></section>;
  if (!rows.length) return null;
  const featured = rows[0];
  const rest = rows.slice(1);
  const FeaturedIcon = kindStyle[featured.kind].icon;
  return (
    <section aria-label="Latest published resources" className={cn("mx-auto max-w-6xl", className)}>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-primary"><Sparkles className="h-3.5 w-3.5" />{year ? "Year " + year + " · Latest additions" : "Fresh across OmpathStudy"}</p>
          <h2 className="mt-1 font-serif text-2xl font-bold text-foreground sm:text-3xl">{year ? "New in Year " + year : "Latest published"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">Notes, MCQs, past papers, flashcards, clinical cases and more.</p>
        </div>
        <Link to={href} className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-primary hover:underline sm:text-sm">View all <ArrowRight className="h-4 w-4" /></Link>
      </div>
      <div className="mt-5 grid gap-3 lg:grid-cols-12">
        <Link to={featured.to} data-no-peek={directNavigation ? "" : undefined} className="group relative min-w-0 overflow-hidden rounded-2xl border border-border bg-card transition-all duration-500 hover:-translate-y-1 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:col-span-5">
          <div className="relative aspect-[16/9] overflow-hidden bg-muted sm:aspect-[5/3] lg:aspect-[4/3]">
            <img src={featured.image || artwork(featured)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.045]" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 text-white sm:p-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur"><FeaturedIcon className="h-3.5 w-3.5" />{featured.kind}</span>
              <h3 className="mt-2 line-clamp-3 font-serif text-xl font-bold leading-tight sm:text-2xl">{featured.title}</h3>
              <p className="mt-1 text-xs text-white/75">{featured.year ? "Year " + featured.year + " · " : ""}{featured.unit} · {ago(featured.at)}</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span className="line-clamp-1 text-muted-foreground">{featured.description || "Open this newly published learning resource."}</span><ArrowRight className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1" /></div>
        </Link>
        <div className="min-w-0 lg:col-span-7">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold text-muted-foreground">{rest.length ? rest.length + " more recent additions" : "More resources are added regularly"}</p>
            <div className="hidden gap-1 sm:flex">
              <button type="button" onClick={() => scroll(-1)} aria-label="Scroll to previous resources" className="rounded-full border border-border p-2 text-muted-foreground transition-colors hover:border-primary hover:text-primary"><ArrowLeft className="h-4 w-4" /></button>
              <button type="button" onClick={() => scroll(1)} aria-label="Scroll to more resources" className="rounded-full border border-border p-2 text-muted-foreground transition-colors hover:border-primary hover:text-primary"><ArrowRight className="h-4 w-4" /></button>
            </div>
          </div>
          <div ref={track} className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-2 lg:overflow-visible">
            {rest.map((r) => {
              const Icon = kindStyle[r.kind].icon;
              return (
                <Link key={r.key} to={r.to} data-no-peek={directNavigation ? "" : undefined} className="group w-[78%] min-w-[220px] snap-start overflow-hidden rounded-xl border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:border-primary/50 hover:shadow-lg sm:w-[48%] lg:w-auto">
                  <div className="relative aspect-[16/9] overflow-hidden bg-muted">
                    <img src={r.image || artwork(r)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-1 text-[10px] font-bold text-foreground shadow-sm backdrop-blur"><Icon className="h-3 w-3 text-primary" />{r.kind}</span>
                  </div>
                  <div className="p-3"><h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-snug text-foreground group-hover:text-primary">{r.title}</h3><p className="mt-1 truncate text-[11px] text-muted-foreground">{r.year ? "Year " + r.year + " · " : ""}{r.unit}</p><p className="mt-2 text-[10px] font-semibold text-muted-foreground">{ago(r.at)}</p></div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">Swipe to browse on mobile. New additions appear automatically after publication.</p>
    </section>
  );
}
