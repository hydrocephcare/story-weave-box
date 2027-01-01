import { forReader, useCampusPlan } from "@/lib/campus";
import { useState, useEffect, useMemo, useRef } from "react";
import SearchExtras from "@/components/SearchExtras";
import LoadMoreButton from "@/components/LoadMoreButton";
import StickyRail from "@/components/StickyRail";
import { EmptyStateHub } from "@/components/YearHubPanel";
import { useSearchParams, Link } from "react-router-dom";
import { ArrowRight, CalendarDays, ChevronDown, FileText, FolderOpen, GraduationCap, LayoutGrid, List, ListChecks } from "lucide-react";
import {
  getCategoryDisplayName,
  getYearFromCategory,
  getPublishedArticleSummaries,
  searchPublishedArticles,
  buildBlogPath,
  type Article,
} from "@/lib/store";
import NoteItem from "@/components/NoteItem";
import NoteCard from "@/components/NoteCard";
import PageBand from "@/components/PageBand";
import UnitPhotoTile from "@/components/UnitPhotoTile";
import { photoFor, photosOnce } from "@/components/UnitTile";
import { sameUnit, unitLabel, unitsOfYear } from "@/lib/unitGroups";
import { getRecentArticles, type RecentArticle } from "@/lib/progress-store";
import { updateMetaTags } from "@/lib/seo";
import { getAllCategories } from "@/lib/store";
import { getYear3Semester } from "@/lib/year3Semesters";
import registry from "@/data/libraries.json";
import { libraryPath } from "@/lib/libraryMeta";
import LibrarySearchHits from "@/components/LibrarySearchHits";
import { useScopedYear } from "@/hooks/useMyYear";
import { rankResults, visibleToYear } from "@/lib/noteRank";
import { groupByTopic, outlineForUnit } from "@/lib/noteTopics";
import { cn } from "@/lib/utils";

const YEARS = ["All", "Year 1", "Year 2", "Year 3", "Year 4", "Year 5", "Year 6"];
const LOAD_MORE_STEP = 20;

function normalizeYear(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed === "All") return "All";
  const match = trimmed.match(/year\s*([1-6])/i);
  return match ? `Year ${match[1]}` : null;
}

function isSharedAponeurosis(article: Pick<Article, "title" | "category">): boolean {
  return /aponeurosis/i.test(`${article.title} ${article.category}`);
}

function belongsToSelectedYear(article: Pick<Article, "title" | "category">, year: string): boolean {
  if (year === "All") return true;
  const articleYear = normalizeYear(getYearFromCategory(article.category));
  return articleYear === year || (year === "Year 2" && isSharedAponeurosis(article));
}

function selectedUnitMatches(article: Pick<Article, "title" | "category">, selectedUnit: string | null): boolean {
  if (!selectedUnit) return true;
  // every spelling and label of a unit ("Paediatrics", "Pediatrics and Child Health") opens the same list
  return article.category === selectedUnit || sameUnit(article.category, selectedUnit);
}

function timeAgo(ms: number): string {
  const diff = Date.now() - ms;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

const YEAR3_SEMESTER_OPTIONS = [
  { value: "1", label: "Semester 1" },
  { value: "2", label: "Semester 2" },
  { value: "3", label: "Semester 3" },
];

function unitMatchesSemester(unitName: string, semester: string | null): boolean {
  if (!semester) return true;
  const sem = getYear3Semester(unitName);
  return semester === "other" ? !sem : String(sem) === semester;
}

export default function Blog() {
  useEffect(() => {
    updateMetaTags({
      title: "Medical study notes by subject, in plain language",
      description: "Clear medical study notes for students of medicine, nursing, clinical medicine, pharmacy and every health course, arranged by subject and free to read.",
    });
  }, []);

  const [searchParams, setSearchParams] = useSearchParams();
  const plan = useCampusPlan(), word = plan ? "unit" : "subject";
  const { year: myYear } = useScopedYear();
  // a student sees their own year and the years below, never the years above, unless "All years" is on
  const visibleYears = YEARS.filter((y) => y === "All" || !myYear || Number(y.slice(-1)) <= myYear);
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(() => searchParams.get("q") || "");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchMatches, setSearchMatches] = useState<Article[] | null>(null);
  const [recentArticles, setRecentArticles] = useState<RecentArticle[]>([]);
  const [visibleCount, setVisibleCount] = useState(20);
  const [view, setView] = useState<"list" | "grid">(() =>
    (localStorage.getItem("ompath_notes_view") as "list" | "grid") || "list",
  );
  const setViewMode = (v: "list" | "grid") => {
    setView(v);
    try { localStorage.setItem("ompath_notes_view", v); } catch { /* ignore */ }
  };
  const [sidebarCats, setSidebarCats] = useState<{ name: string; articles: number; flashcards: number; mcqs: number }[]>([]);
  const [sortBy, setSortBy] = useState<"updated" | "az" | "read">(
    () => (localStorage.getItem("ompath_notes_sort") as "updated" | "az" | "read") || "updated",
  );
  const [kindFilter, setKindFilter] = useState<"all" | "mcq" | "essay" | "notes">("all");
  const setSort = (s: "updated" | "az" | "read") => {
    setSortBy(s);
    try { localStorage.setItem("ompath_notes_sort", s); } catch { /* ignore */ }
  };

  useEffect(() => {
    getAllCategories().then(setSidebarCats).catch(() => {});
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;
      if (event.key === "/" && !isTyping) {
        event.preventDefault();
        document.getElementById("note-search")?.focus();
      }
      if (event.key === "Escape" && search) setSearch("");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [search]);

  const selectedYear = !plan ? "All" :
    normalizeYear(searchParams.get("year")) ||
    normalizeYear(sessionStorage.getItem("nav_year_filter")) ||
    "All";

  const selectedUnit = searchParams.get("unit");
  const selectedSemester = selectedYear === "Year 3" ? searchParams.get("sem") : null;
  const selectedTrack = selectedYear === "Year 3" ? searchParams.get("track") : null;
  const selectedResource = selectedYear === "Year 3" ? searchParams.get("resource") : null;

  const firstFilter = useRef(true);
  useEffect(() => {
    if (firstFilter.current) { firstFilter.current = false; return; }
    window.scrollTo({ top: 0 });
  }, [selectedYear, selectedUnit]);

  useEffect(() => {
    const qpYear = normalizeYear(searchParams.get("year"));
    const savedYear = normalizeYear(sessionStorage.getItem("nav_year_filter"));
    if (plan && !qpYear && savedYear && savedYear !== "All") {
      const p = new URLSearchParams(searchParams); p.set("year", savedYear);
      setSearchParams(p, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    getPublishedArticleSummaries(selectedYear === "All" ? undefined : selectedYear)
      .then((data) => {
        if (mounted) setArticles(data);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    setRecentArticles(getRecentArticles());
    setVisibleCount(20);
    return () => { mounted = false; };
  }, [selectedYear]);

  useEffect(() => {
    const normalizedSearch = search.trim();
    if (!normalizedSearch) {
      setSearchMatches(null);
      return;
    }
    const t = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const results = await searchPublishedArticles(
          normalizedSearch,
          selectedYear === "All" ? undefined : selectedYear,
          undefined,
        );
        setSearchMatches(results.filter((a) => a.category !== "Stories"));
      } finally {
        setSearchLoading(false);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [search, selectedYear]);

  /** Every filter keeps the search text, so choosing a year or unit never wipes what was typed. */
  const withQ = (p: Record<string, string>): Record<string, string> => (search.trim() ? { ...p, q: search.trim() } : p);
  const qInUrl = searchParams.get("q") || "";
  const wroteQ = useRef(qInUrl); // what this page last wrote to the address, so only a real outside change (the Back button) replaces the text box
  useEffect(() => { if (qInUrl === wroteQ.current) return; wroteQ.current = qInUrl; if (qInUrl !== search.trim()) setSearch(qInUrl); }, [qInUrl]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (search.trim() === qInUrl) return;
    const t = window.setTimeout(() => {
      const p = new URLSearchParams(searchParams);
      if (search.trim()) p.set("q", search.trim()); else p.delete("q");
      wroteQ.current = search.trim();
      setSearchParams(p, { replace: true });
      try { sessionStorage.setItem("ompath_last_search", search.trim()); } catch { /* storage blocked */ }
    }, 450);
    return () => window.clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const setYear = (year: string) => {
    sessionStorage.setItem("nav_year_filter", year);
    if (year === "All") setSearchParams(withQ({}));
    else setSearchParams(withQ({ year }));
  };

  const setUnit = (unit: string | null) => {
    const params: Record<string, string> = {};
    if (selectedYear !== "All") params.year = selectedYear;
    if (selectedYear === "Year 3") {
      if (unit) {
        const sem = getYear3Semester(getCategoryDisplayName(unit));
        params.sem = sem ? String(sem) : "other";
      } else if (selectedSemester) {
        params.sem = selectedSemester;
      }
    }
    if (unit) params.unit = unit;
    setSearchParams(withQ(unit || selectedYear !== "All" ? params : {}));
    setVisibleCount(20);
  };

  const setSemester = (sem: string | null) => {
    const params: Record<string, string> = { year: selectedYear };
    if (sem) params.sem = sem;
    setSearchParams(withQ(params));
    setVisibleCount(20);
  };

  const filteredBase = useMemo(() => {
    const isSearching = search.trim().length > 0;
    const base = isSearching
      ? searchMatches || []
      : articles.filter(a => {
          if (a.category === "Stories") return false;
          const matchesYear = belongsToSelectedYear(a, selectedYear);
          const matchesUnit = selectedUnitMatches(a, selectedUnit);
          const articleSemester = [1, 2, 3].includes(Number(a.semester_number))
            ? String(a.semester_number)
            : getYear3Semester(getCategoryDisplayName(a.category || ""))?.toString() || "other";
          const matchesSemester =
            !selectedSemester ||
            articleSemester === selectedSemester;
          const unitName = getCategoryDisplayName(a.category || "");
          const matchesTrack = !selectedTrack ||
            (selectedTrack === "paper-1" && /bacteriology|parasitology/i.test(unitName)) ||
            (selectedTrack === "paper-2" && /mycology|virology/i.test(unitName));
          const resourceText = `${a.content_type || ""} ${a.title}`;
          const isCat = /\bCAT\b|continuous assessment/i.test(resourceText);
          const isExam = /past paper|supplementary|end[- ]of[- ]year|\bexam(?:ination)?\b/i.test(resourceText);
          const matchesResource = !selectedResource || (selectedResource === "cat" && isCat) || (selectedResource === "exam" && isExam) || (selectedResource === "notes" && !isCat && !isExam);
          return matchesYear && matchesUnit && matchesSemester && matchesTrack && matchesResource;
        });

    const allowedBase = base.filter((a) => visibleToYear(a.category, myYear));
    const kindOf = (a: any) => {
      const k = (a.content_kind || "").toLowerCase();
      if (k.includes("mcq") && k.includes("essay")) return "both";
      if (k.includes("mcq")) return "mcq";
      if (k.includes("essay")) return "essay";
      return "notes";
    };
    const kindFiltered = kindFilter === "all"
      ? allowedBase
      : allowedBase.filter((a) => {
          const k = kindOf(a);
          return k === kindFilter || (k === "both" && kindFilter !== "notes");
        });

    const lastReadAt = (id: string) => {
      const hit = recentArticles.find((r: any) => r.id === id) as any;
      return hit?.visitedAt || 0;
    };

    const sorted = [...kindFiltered].sort((a, b) => {
      if (sortBy === "az") return (a.title || "").localeCompare(b.title || "");
      if (sortBy === "read") return lastReadAt(b.id) - lastReadAt(a.id);
      return (
        new Date(b.updated_at || b.created_at).getTime() -
        new Date(a.updated_at || a.created_at).getTime()
      );
    });

    const seen = new Set<string>();
    return sorted.filter(a => {
      if (seen.has(a.id)) return false;
      seen.add(a.id);
      return true;
    });
  }, [articles, search, searchMatches, selectedYear, selectedUnit, selectedSemester, selectedTrack, selectedResource, sortBy, kindFilter, recentArticles, myYear]);

  // only used to point the optional pack link at the unit the search means; the results list itself is the plain list
  const ranked = useMemo(() => (search.trim().length > 1 ? rankResults(filteredBase as any[], search, selectedUnit) : null), [filteredBase, search, selectedUnit]);
  // a search lists the same rows in this order: the unit's own notes, its lecturers' slides and PDFs, its papers, then notes from other units and years (a chosen sort wins)
  const filtered = useMemo(() => (ranked && sortBy === "updated" ? (ranked.groups.flatMap((g) => g.items) as typeof filteredBase) : filteredBase), [ranked, filteredBase, sortBy]);
  // a unit opened without a search reads as its syllabus: the notes under the topics of the unit's course outline
  const topicGroups = useMemo(() => {
    if (!selectedUnit || search.trim() || sortBy !== "updated" || kindFilter !== "all") return null;
    const o = outlineForUnit(selectedUnit);
    if (!o) return null;
    const g = groupByTopic(filtered, o);
    return g.length >= 2 ? g : null;
  }, [selectedUnit, search, sortBy, kindFilter, filtered]);

  const showYearPicker = selectedYear === "All" && !selectedUnit && !search.trim();
  const subjects = useMemo(() => (plan ? [] : unitsOfYear(sidebarCats, null).filter((u) => u.articles > 0).sort((a, b) => b.articles - a.articles)), [plan, sidebarCats]);
  const subjectPhotos = useMemo(() => photosOnce(subjects.slice(0, 9).map((u) => u.name)), [subjects]);
  const shelves = useMemo(() => visibleYears.filter((y) => y !== "All").map((y) => Number(y.slice(5)))
    .sort((a, b) => (a === myYear ? -1 : b === myYear ? 1 : a - b))
    .map((y) => { const units = unitsOfYear(sidebarCats, y).filter((u) => u.articles > 0).sort((a, b) => b.articles - a.articles); return { year: y, units, notes: units.reduce((n, u) => n + u.articles, 0) }; })
    .filter((s) => s.units.length > 0), [sidebarCats, myYear, visibleYears.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredRecentArticles = useMemo(() => {
    if (selectedYear === "All") return recentArticles;
    const byId = new Map(articles.map(a => [a.id, a]));
    return recentArticles.filter(r => {
      const a = byId.get(r.id);
      return a && belongsToSelectedYear(a, selectedYear);
    });
  }, [articles, recentArticles, selectedYear]);

  const unitsForYear = useMemo(() => {
    if (selectedYear === "All" && plan) return [];
    const units = new Map<string, { category: string; name: string; count: number }>();
    articles.forEach((a) => {
      if (a.category === "Stories" || !belongsToSelectedYear(a, selectedYear)) return;
      const category = selectedYear === "Year 2" && isSharedAponeurosis(a) ? a.category.replace(/^Year 1:/i, "Year 2:") : a.category;
      const name = unitLabel(category);
      const unit = units.get(name.toLowerCase());
      if (unit) unit.count += 1; else units.set(name.toLowerCase(), { category, name, count: 1 });
    });
    return [...units.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [articles, selectedYear, plan]);

  const unitsForSelection = useMemo(() => {
    if (selectedYear !== "Year 3" || !selectedSemester) return unitsForYear;
    return unitsForYear.filter(u => unitMatchesSemester(u.name, selectedSemester));
  }, [unitsForYear, selectedYear, selectedSemester]);

  const year3SemesterCounts = useMemo(() => {
    const counts: Record<string, number> = { "1": 0, "2": 0, "3": 0, other: 0 };
    if (selectedYear !== "Year 3") return counts;
    unitsForYear.forEach(u => {
      const sem = getYear3Semester(u.name);
      counts[sem ? String(sem) : "other"] += u.count;
    });
    return counts;
  }, [unitsForYear, selectedYear]);

  const yearNum = selectedYear === "All" ? null : Number(selectedYear.slice(5));
  const library = yearNum ? registry.libraries.find((l) => l.year === yearNum) : undefined;
  const searching = search.trim().length > 0;
  const unitName = selectedUnit ? unitLabel(selectedUnit) : "";
  const yearQuery = encodeURIComponent(selectedYear);
  const unitPhotos = useMemo(() => photosOnce(unitsForSelection.map((u) => u.name)), [unitsForSelection]);
  // the shelves share one page, so a picture used for one year is not used again for another
  const shelfPhotos = useMemo(() => {
    const taken = new Set<string>(), out = new Map<string, string>();
    for (const s of shelves) for (const u of s.units.slice(0, 3)) { const photo = photoFor(u.name); if (photo && !taken.has(photo)) { taken.add(photo); out.set(`${s.year}:${u.name}`, photo); } }
    return out;
  }, [shelves]);
  const totalNotes = plan ? shelves.reduce((n, s) => n + s.notes, 0) : subjects.reduce((n, u) => n + u.articles, 0);
  const yearLinks = yearNum ? [
    { to: `/mcqs?year=${yearQuery}${unitName ? `&unit=${encodeURIComponent(unitName)}` : ""}`, label: "MCQs", icon: ListChecks },
    { to: `/flashcards?year=${yearQuery}`, label: "Flashcards", icon: GraduationCap },
    { to: `/papers?year=${yearNum}`, label: "Past papers", icon: FileText },
    ...(library ? [{ to: libraryPath(library), label: "Books, slides and files", icon: FolderOpen }] : []),
    { to: `/timetable/year-${yearNum}`, label: "Timetable", icon: CalendarDays },
  ] : [];
  const unitLink = (category: string, year = selectedYear) => `/blog?year=${encodeURIComponent(year)}&unit=${encodeURIComponent(category)}`;
  const notesList = (items: Article[]) => view === "grid"
    ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.map((a) => <NoteCard key={a.id} article={a} />)}</div>
    : <ul>{items.map((a) => <NoteItem key={a.id} article={a} showUnit={!selectedUnit} />)}</ul>;

  return (
    <div className="min-h-dvh bg-background">
      <PageBand
        crumbs={!plan && selectedUnit ? [{ label: "Notes", to: "/blog" }, { label: unitName }] : yearNum ? [{ label: "Notes", to: "/blog" }, ...(selectedUnit ? [{ label: selectedYear, to: `/blog?year=${yearQuery}` }, { label: unitName }] : [{ label: selectedYear }])] : undefined}
        title={unitName || (yearNum ? `Year ${yearNum} notes` : "Study notes")}
        lead={selectedUnit ? (loading ? `Opening the ${word}…` : `${unitsForYear.find((u) => sameUnit(u.category, selectedUnit))?.count ?? filtered.length} notes${topicGroups ? `, sorted into the ${topicGroups.length} topics of the course outline` : ""}.`)
          : yearNum ? "Choose a unit, or read what was updated last."
          : totalNotes ? `${totalNotes.toLocaleString()} notes for health students, ${plan ? "by year and unit" : "arranged by subject"}.` : "Notes for health students, arranged by subject."}
        photo={unitName ? photoFor(unitName) || undefined : undefined}
        search={{ value: search, onChange: setSearch, id: "note-search", placeholder: yearNum ? `Search Year ${yearNum} notes` : "Search all notes" }}
        tabs={visibleYears.map((y) => ({ value: y === "All" ? null : Number(y.slice(5)), label: y === "All" ? "All years" : y }))}
        tab={yearNum}
        onTab={(y) => setYear(y ? `Year ${y}` : "All")}
      />

      {showYearPicker ? (
        <div className="mx-auto max-w-6xl gap-12 px-5 py-9 sm:py-11 lg:grid lg:grid-cols-[minmax(0,1fr)_290px]">
          <div className="space-y-11">
            {plan && !shelves.length && Array.from({ length: 3 }, (_, i) => <div key={i} className="h-52 animate-pulse rounded-xl bg-muted" />)}
            {!plan && (
              <section aria-labelledby="subjects">
                <h2 id="subjects" className="font-serif text-2xl font-bold tracking-tight">Choose a subject</h2>
                {!subjects.length ? <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{Array.from({ length: 9 }, (_, i) => <div key={i} className="aspect-[16/10] animate-pulse rounded-xl bg-muted" />)}</div> : <>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {subjects.slice(0, 9).map((u) => <UnitPhotoTile key={u.key} name={u.name} photo={subjectPhotos.get(u.name)} detail={`${u.articles} notes`} to={`/blog?unit=${encodeURIComponent(u.name)}`} className="aspect-[16/10]" />)}
                  </div>
                  <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
                    {subjects.slice(9).map((u) => <li key={u.key}><Link to={`/blog?unit=${encodeURIComponent(u.name)}`} className="group flex items-baseline justify-between gap-3 border-b border-border/70 py-2.5 text-[15px]"><span className="min-w-0 truncate font-semibold group-hover:text-primary">{u.name}</span><span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">{u.articles}</span></Link></li>)}
                  </ul>
                </>}
              </section>
            )}
            {plan && shelves.map((s) => (
              <section key={s.year} aria-labelledby={`shelf-${s.year}`}>
                <div className="flex items-baseline justify-between gap-4">
                  <h2 id={`shelf-${s.year}`} className="font-serif text-2xl font-bold tracking-tight">Year {s.year} <span className="ml-1 font-sans text-sm font-normal text-muted-foreground">{s.notes} notes</span></h2>
                  <Link to={`/blog?year=Year%20${s.year}`} className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-primary hover:underline">Open <ArrowRight className="h-4 w-4" aria-hidden /></Link>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {s.units.slice(0, 3).map((u, i) => <UnitPhotoTile key={u.key} name={u.name} photo={shelfPhotos.get(`${s.year}:${u.name}`)} detail={`${u.articles} notes`} to={unitLink(u.category, `Year ${s.year}`)} className={cn("aspect-[16/10]", i === 2 && "hidden sm:flex")} />)}
                </div>
                {s.units.length > 3 && (
                  <ul className="mt-2 grid gap-x-8 sm:grid-cols-2">
                    {s.units.slice(3, 11).map((u) => <li key={u.key}><Link to={unitLink(u.category, `Year ${s.year}`)} className="group flex items-baseline justify-between gap-3 border-b border-border/70 py-2.5 text-[15px]"><span className="min-w-0 truncate font-semibold group-hover:text-primary">{u.name}</span><span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">{u.articles}</span></Link></li>)}
                  </ul>
                )}
                {s.units.length > 11 && <Link to={`/blog?year=Year%20${s.year}`} className="mt-3 inline-block text-sm font-bold text-primary hover:underline">All {s.units.length} units</Link>}
              </section>
            ))}
          </div>
          <aside className="mt-12 lg:mt-0" aria-label="Reading">
            <StickyRail className="space-y-9">
              {recentArticles.length > 0 && (
                <section>
                  <h2 className="border-b-2 border-foreground pb-2 text-[15px] font-bold">Continue reading</h2>
                  <ul>{recentArticles.slice(0, 4).map((r) => <li key={r.id} className="border-b border-border/70"><Link to={buildBlogPath(r)} className="block py-2.5 hover:text-primary"><span className="line-clamp-2 text-sm font-semibold leading-snug">{r.title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{timeAgo(r.visitedAt)}</span></Link></li>)}</ul>
                </section>
              )}
              <section>
                <h2 className="border-b-2 border-foreground pb-2 text-[15px] font-bold">Updated last</h2>
                {loading ? <div className="mt-3 space-y-3">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-10 animate-pulse rounded bg-muted" />)}</div>
                  : <ul>{filtered.slice(0, 7).map((a) => <li key={a.id} className="border-b border-border/70"><Link to={buildBlogPath(a)} className="block py-2.5 hover:text-primary"><span className="line-clamp-2 text-sm font-semibold leading-snug">{forReader(a.title, plan)}</span><span className="mt-0.5 block text-xs text-muted-foreground">{plan && getYearFromCategory(a.category) ? `${getYearFromCategory(a.category)}, ` : ""}{unitLabel(a.category)}</span></Link></li>)}</ul>}
                <Link to="/new-notes" className="mt-3 inline-block text-sm font-bold text-primary hover:underline">All new notes</Link>
              </section>
            </StickyRail>
          </aside>
        </div>
      ) : (
        <div className="mx-auto max-w-6xl gap-10 px-5 py-7 sm:py-9 lg:grid lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="hidden lg:block" aria-label="Units">
            {(yearNum || (!plan && selectedUnit)) && <StickyRail>
              <div className="max-h-[calc(100vh-6rem)] overflow-y-auto [scrollbar-width:none] pr-1">
                <h2 className="pb-1.5 text-sm font-bold">{plan ? "Units" : "Subjects"}</h2>
                <ul className="border-l border-border">
                  {unitsForSelection.map((u) => {
                    const on = !!selectedUnit && sameUnit(u.category, selectedUnit);
                    return <li key={u.category}><button type="button" onClick={() => setUnit(on ? null : u.category)} aria-current={on ? "page" : undefined} className={cn("-ml-px flex w-full items-baseline justify-between gap-2 border-l-2 py-1.5 pl-3 text-left text-sm", on ? "border-primary font-bold text-primary" : "border-transparent text-muted-foreground hover:border-foreground/40 hover:text-foreground")}><span className="min-w-0">{u.name}</span><span className="shrink-0 text-xs tabular-nums opacity-70">{u.count}</span></button></li>;
                  })}
                </ul>
                {yearNum && <h2 className="pb-1 pt-6 text-sm font-bold">Also for Year {yearNum}</h2>}
                <ul>{yearLinks.map((l) => <li key={l.label}><Link to={l.to} className="flex items-center gap-2.5 py-1.5 text-sm text-muted-foreground hover:text-foreground"><l.icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />{l.label}</Link></li>)}</ul>
              </div>
            </StickyRail>}
          </aside>

          <div className="min-w-0">
            {/* phones: the same units and links without the side list */}
            {(yearNum || (!plan && selectedUnit)) && !searching && (
              <div className="mb-6 lg:hidden">
                {selectedUnit && (
                  <label className="relative block"><span className="sr-only">{plan ? "Unit" : "Subject"}</span>
                    <select value={unitsForYear.find((u) => sameUnit(u.category, selectedUnit))?.category ?? ""} onChange={(e) => setUnit(e.target.value || null)} className="h-12 w-full appearance-none rounded-lg border border-input bg-card px-4 pr-10 text-[15px] font-semibold">
                      <option value="">All {word}s</option>{unitsForSelection.map((u) => <option key={u.category} value={u.category}>{u.name} ({u.count})</option>)}
                    </select><ChevronDown className="pointer-events-none absolute right-3.5 top-4 h-4 w-4 text-muted-foreground" aria-hidden />
                  </label>
                )}
                <div className={cn("-mx-5 flex gap-5 overflow-x-auto px-5 text-sm font-semibold", selectedUnit && "mt-4")} style={{ scrollbarWidth: "none" }}>{yearLinks.map((l) => <Link key={l.label} to={l.to} className="flex shrink-0 items-center gap-1.5 text-primary"><l.icon className="h-4 w-4" aria-hidden />{l.label}</Link>)}</div>
              </div>
            )}

            {searching && (
              <div className="mb-6">
                <p className="text-[15px] font-semibold">{searchLoading ? "Searching…" : filtered.length === 0 ? `Nothing found for “${search.trim()}”` : `${filtered.length} notes for “${search.trim()}”`}</p>
                {search.trim().length > 2 && !searchLoading && filtered.length > 0 && <>
                  {ranked?.primary && <p className="mt-1 text-sm text-muted-foreground">Notes from {unitLabel(ranked.primary)}{plan && getYearFromCategory(ranked.primary) ? `, ${getYearFromCategory(ranked.primary)}` : ""} come first, then its slides and PDFs, then other {word}s.</p>}
                  <Link to={`/revision-pack?q=${encodeURIComponent(search.trim())}${ranked?.primary ? `&unit=${encodeURIComponent(ranked.primary)}` : ""}`} className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">Read “{search.trim()}” as one pack <ArrowRight className="h-4 w-4" aria-hidden /></Link>
                </>}
                <SearchExtras query={search} year={yearNum} unit={selectedUnit} />
                <LibrarySearchHits query={search} year={yearNum} />
              </div>
            )}

            {selectedYear === "Year 3" && !searching && (
              <div className="mb-6 flex rounded-lg bg-muted p-1 sm:inline-flex" role="group" aria-label="Semester">
                {[{ value: "", label: "All" }, ...YEAR3_SEMESTER_OPTIONS].map((o) => <button key={o.label} type="button" aria-pressed={(selectedSemester ?? "") === o.value} onClick={() => setSemester(o.value || null)} className={cn("h-9 flex-1 whitespace-nowrap rounded-md px-3 text-sm font-semibold sm:flex-none sm:px-4", (selectedSemester ?? "") === o.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{o.label}{o.value && <span className="ml-1.5 hidden font-normal opacity-70 sm:inline">{year3SemesterCounts[o.value] ?? 0}</span>}</button>)}
              </div>
            )}

            {!selectedUnit && !searching && (
              <section aria-label={plan ? "Units" : "Subjects"} className="mb-11">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                  {loading && !unitsForSelection.length ? Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-[4/3] animate-pulse rounded-xl bg-muted" />)
                    : unitsForSelection.map((u) => <UnitPhotoTile key={u.category} name={u.name} photo={unitPhotos.get(u.name)} detail={`${u.count} ${u.count === 1 ? "note" : "notes"}`} to={unitLink(u.category) + (selectedSemester ? `&sem=${selectedSemester}` : "")} />)}
                </div>
              </section>
            )}

            {!selectedUnit && !searching && filteredRecentArticles.length > 0 && (
              <section className="mb-11">
                <h2 className="font-serif text-xl font-bold">Continue reading</h2>
                <ul className="mt-2 border-t border-border">{filteredRecentArticles.slice(0, 3).map((r) => <li key={r.id} className="border-b border-border/70"><Link to={buildBlogPath(r)} className="flex items-baseline justify-between gap-4 py-3 hover:text-primary"><span className="min-w-0 truncate text-[15px] font-semibold">{r.title}</span><span className="shrink-0 text-xs text-muted-foreground">{timeAgo(r.visitedAt)}</span></Link></li>)}</ul>
              </section>
            )}

            <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-foreground pb-2.5">
              <h2 className="font-serif text-xl font-bold">{searching ? "Results" : selectedUnit ? `Notes in this ${word}` : "Updated last"}</h2>
              <div className="flex items-center gap-1">
                {([[kindFilter, setKindFilter, "Kind", [["all", "All kinds"], ["notes", "Notes"], ["mcq", "MCQs"], ["essay", "Essays"]]], [sortBy, setSort, "Sort", [["updated", selectedUnit ? "By topic" : "Newest"], ["read", "Last read"], ["az", "A to Z"]]]] as [string, (v: never) => void, string, string[][]][]).map(([value, set, label, options]) => (
                  <select key={label} value={value} onChange={(e) => set(e.target.value as never)} aria-label={label} className="h-9 rounded-md bg-transparent px-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground">{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
                ))}
                {([["list", List, "List"], ["grid", LayoutGrid, "Cards"]] as const).map(([v, Icon, label]) => <button key={v} type="button" onClick={() => setViewMode(v)} aria-label={`${label} view`} aria-pressed={view === v} className={cn("hidden h-9 w-9 items-center justify-center rounded-md sm:flex", view === v ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}><Icon className="h-4 w-4" /></button>)}
              </div>
            </div>

            {loading || (searching && searchLoading && !filtered.length) ? (
              <div className="mt-4 space-y-4">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />)}</div>
            ) : filtered.length === 0 ? (
              <div className="py-12 text-center">
                <p className="font-serif text-lg font-bold">No notes here yet</p>
                <p className="mt-1 text-sm text-muted-foreground">Try a shorter search, another {word} or another kind.</p>
                {(searching || selectedUnit || kindFilter !== "all") && <button type="button" onClick={() => { setSearch(""); setKindFilter("all"); if (selectedUnit) setUnit(null); }} className="mt-4 h-10 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground">Clear filters</button>}
                <EmptyStateHub year={yearNum} />
              </div>
            ) : topicGroups ? (
              <>
                <nav aria-label="Topics" className="flex gap-x-5 gap-y-1.5 overflow-x-auto border-b border-border py-3 text-sm sm:flex-wrap" style={{ scrollbarWidth: "none" }}>
                  {topicGroups.map((g) => <a key={g.id} href={`#topic-${g.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`topic-${g.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="shrink-0 font-semibold text-primary hover:underline">{g.title} <span className="font-normal text-muted-foreground">{g.items.length}</span></a>)}
                </nav>
                {topicGroups.map((g) => (
                  <section key={g.id} id={`topic-${g.id}`} aria-label={g.title} className="scroll-mt-20 pt-8">
                    <h3 className="mb-1 font-serif text-lg font-bold">{g.title}</h3>
                    {notesList(g.items as Article[])}
                  </section>
                ))}
              </>
            ) : (
              <div className={view === "grid" ? "mt-4" : ""}>
                {notesList(filtered.slice(0, visibleCount))}
                {filtered.length > visibleCount && <LoadMoreButton onMore={() => setVisibleCount((n) => n + LOAD_MORE_STEP)} className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-border text-sm font-bold hover:bg-muted">Show more notes <span className="font-normal text-muted-foreground">{filtered.length - visibleCount} left</span></LoadMoreButton>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
