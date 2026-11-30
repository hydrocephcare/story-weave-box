import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, BookMarked, Minus, CalendarDays, ClipboardList, CornerDownLeft, File, FileText, FolderOpen, GraduationCap, Layers, Loader2, Newspaper, Presentation, Search, Film, Image as ImageIcon, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSiteSearch } from "@/hooks/useSiteSearch";
import { groupSiteHits, type SiteHit } from "@/lib/siteSearch";
import { logSearch } from "@/lib/search";
import Highlight from "@/components/Highlight";
import { HitIcon } from "@/components/HitIcon";
import { OPEN_SEARCH_EVENT } from "@/lib/searchEvents";
import { openAI } from "@/lib/aiEvents";
import { slugFromName, topicPath, useTopicIndex } from "@/lib/topics";
import { useMyYear } from "@/hooks/useMyYear";
import { parseQuery } from "@/lib/ompathAiQuery";
import OmpathMark from "@/components/ai/OmpathMark";
import { Answer } from "@/components/ai/AnswerText";
import { useAccess } from "@/lib/access";
import { askable } from "@/lib/quickAnswer";
import DidYouMean from "@/components/DidYouMean";
import { useWebMedia } from "@/lib/webMedia";


const revisionPackHref = (topicName: string, category?: string) => {
  const params = new URLSearchParams({ topic: topicName });
  const year = category?.match(/year\s*(\d)/i)?.[1];
  if (year) params.set("year", year);
  if (category) params.set("unit", category);
  return `/revision-pack?${params.toString()}`;
};

const RECENT_KEY = "ompath_recent_searches";
const readRecent = (): string[] => { try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"); return Array.isArray(v) ? v.slice(0, 6) : []; } catch { return []; } };
const SUGGESTED = [
  { label: "Today's timetable", href: "/dashboard", icon: CalendarDays },
  { label: "Smart revision", href: "/revise", icon: GraduationCap },
  { label: "Course outlines", href: "/course-outlines", icon: ClipboardList },
  { label: "Year 1 library", href: "/library/year-1", icon: FolderOpen },
];
/** Visual topic result using only Wikimedia files with a verified open licence. */
function VisualTopicResult({ item, onOpen, onRevision }: { item: { s: string; n: string; c: string; d: number; q: number }; onOpen: () => void; onRevision: () => void }) {
  const media = useWebMedia(item.n);
  const picture = media?.hero ?? media?.more?.[0] ?? null;
  return (
    <div className="mb-2 overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-sm">
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 p-2.5 text-left transition hover:bg-primary/5">
        {picture ? (
          <img src={picture.u} alt={picture.title || item.n} loading="lazy" decoding="async" className="h-20 w-24 shrink-0 rounded-xl bg-white object-contain p-1 ring-1 ring-border/60 sm:h-24 sm:w-32" />
        ) : (
          <span className="flex h-20 w-24 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:h-24 sm:w-32"><BookOpen className="h-7 w-7" aria-hidden /></span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-primary">Topic match</span>
          <span className="mt-1 block text-sm font-bold leading-snug text-foreground">{item.n}</span>
          <span className="mt-1 block text-[11px] leading-relaxed text-muted-foreground">Complete topic · {Math.max(1, item.d)} related pages{item.q ? " · " + item.q + " questions" : ""}</span>
          <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-primary">Open full topic <ArrowRight className="h-3.5 w-3.5" /></span>
        </span>
      </button>
      {picture && <div className="border-t border-border/70 px-3 py-1.5 text-[10px] text-muted-foreground"><a href={picture.page} target="_blank" rel="noreferrer" className="hover:underline">{picture.credit} · {picture.licence}</a></div>}
      <div className="px-3 pb-2"><button type="button" onClick={onRevision} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-foreground/75 hover:bg-muted hover:text-primary"><BookMarked className="h-3.5 w-3.5" /> Open Revision Pack{item.c ? " · " + item.c : ""}</button></div>
    </div>
  );
}


/** Ctrl/⌘ + K anywhere: live search over notes, library files, outline topics and pages. */
export default function SearchPalette() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const deferredQuery = useDeferredValue(q);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const [mini, setMini] = useState(false); // shrunk to a small pill so the page can be read while the search waits
  const topicIndex = useTopicIndex();
  const listRef = useRef<HTMLDivElement>(null);
  const { year: myYear } = useMyYear();
  const { hits, loading, searched } = useSiteSearch(deferredQuery, { prefer: myYear }, open);
  const topic = useMemo(() => parseQuery(deferredQuery).topic || deferredQuery.trim(), [deferredQuery]);
  const askAi = useCallback((question: string) => { setOpen(false); setQ(""); window.setTimeout(() => openAI(question), 60); }, []);


  const topicHits = useMemo(() => {
    const needle = deferredQuery.trim().toLowerCase();
    if (needle.length < 3 || !topicIndex) return [];
    return topicIndex.filter((t) => t.n.toLowerCase() === needle || t.a.some((a) => a.toLowerCase() === needle) || t.n.toLowerCase().startsWith(needle)).sort((a, b) => Number(b.ai) - Number(a.ai) || b.d - a.d).slice(0, 2);
  }, [deferredQuery, topicIndex]);

  // the card under the search box opens the full topic page (written once, then kept); no AI is spent while typing
  const readMore = askable(q.trim()) && searched && !loading && topicHits.length === 0 && !/(outline|timetable|past papers?|cat|exams?|notes|mcqs?|flashcards?)\s*$/i.test(q.trim());

  const shown = useMemo(() => hits.slice(0, 24), [hits]);
  const groups = useMemo(() => groupSiteHits(shown), [shown]);
  const flat = useMemo(() => groups.flatMap((g) => g.rows), [groups]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setRecent(readRecent()); setMini(false); setOpen((o) => !o); }
    };
    const onOpen = (e: Event) => { setRecent(readRecent()); setQ(String((e as CustomEvent).detail ?? "")); setMini(false); setOpen(true); };
    const w = window as unknown as { __ompathSearchPending?: string };
    if (w.__ompathSearchPending !== undefined) { setRecent(readRecent()); setQ(w.__ompathSearchPending); setOpen(true); delete w.__ompathSearchPending; }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener(OPEN_SEARCH_EVENT, onOpen); };
  }, []);

  useEffect(() => { setActive(0); }, [q, hits]);
  useEffect(() => { listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active]);

  const go = useCallback((hit: SiteHit) => {
    const term = q.trim();
    if (term) {
      try { localStorage.setItem(RECENT_KEY, JSON.stringify([term, ...readRecent().filter((r) => r !== term)].slice(0, 6))); } catch { /* storage blocked */ }
      void logSearch(term, hits.length, { type: hit.kind, id: hit.key });
    }
    setOpen(false); setQ("");
    navigate(hit.href);
  }, [q, hits.length, navigate]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, flat.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (e.shiftKey && q.trim().length >= 3) { askAi(q.trim()); return; }
      if (flat[active]) go(flat[active]);
      else if (q.trim().length >= 2) { setOpen(false); navigate(`/search?q=${encodeURIComponent(q.trim())}`); }
    }
  };

  let idx = -1;
  return (
    <>
    {mini && !open && q.trim() && (
      <div className="fixed bottom-20 left-3 z-50 flex max-w-[calc(100vw-1.5rem)] items-center gap-1 rounded-full border border-primary/40 bg-background py-1 pl-3 pr-1 shadow-lg print:hidden">
        <button type="button" onClick={() => { setMini(false); setOpen(true); }} className="flex min-w-0 items-center gap-2 text-sm font-semibold text-primary"><Search className="h-4 w-4 shrink-0" aria-hidden /><span className="max-w-[40vw] truncate">{q.trim()}</span></button>
        <button type="button" onClick={() => { setMini(false); setQ(""); }} aria-label="Close search" className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-muted"><X className="h-3.5 w-3.5" /></button>
      </div>
    )}
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o && !mini) setQ(""); }}>
      <DialogContent className="top-[12%] flex max-h-[78dvh] w-[94vw] max-w-2xl translate-y-0 flex-col gap-0 overflow-hidden p-0 [&>button]:hidden">
        <DialogTitle className="sr-only">Search the site</DialogTitle>
        <DialogDescription className="sr-only">Search notes, library files, course outline topics and pages. Use the arrow keys and Enter.</DialogDescription>
        <div className="flex items-center gap-3 border-b border-border px-4">
          {loading ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary" /> : <Search className="h-5 w-5 shrink-0 text-muted-foreground" />}
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search notes, files, outlines, pages…"
            aria-label="Search the site"
            className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
          />
          <button type="button" onClick={() => { setMini(true); setOpen(false); }} aria-label="Minimize search" title="Minimize" className="rounded-md border border-border px-2 py-1 text-muted-foreground hover:text-foreground"><Minus className="h-3.5 w-3.5" /></button>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close search" className="rounded-md border border-border px-2 py-1 text-[10px] font-bold text-muted-foreground hover:text-foreground sm:hidden"><X className="h-3.5 w-3.5" /></button>
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground sm:block">Esc</kbd>
        </div>

        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2">
          {q.trim().length < 2 ? (
            <div className="space-y-4 px-4 py-3">
              {recent.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Recent searches</p>
                  <div className="flex flex-wrap gap-1.5">{recent.map((r) => <button key={r} type="button" onClick={() => setQ(r)} className="rounded-full border border-border px-3 py-1 text-xs font-semibold hover:border-primary/50 hover:text-primary">{r}</button>)}</div>
                </div>
              )}
              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Jump to</p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {SUGGESTED.map((s) => <button key={s.href} type="button" onClick={() => { setOpen(false); navigate(s.href); }} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm font-semibold hover:border-primary/50 hover:bg-primary/5"><s.icon className="h-4 w-4 text-primary" /> {s.label}</button>)}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">Type at least two letters — try “pharmacology”, “MBMM 3333” or “anaemia”.</p>
            </div>
          ) : null}
          {q.trim().length >= 3 && (
            <div className="mx-3 mb-2 mt-1 rounded-xl border border-primary/25 bg-primary/5 p-2.5">
              <button type="button" onClick={() => askAi(q.trim())} className="flex w-full items-center gap-3 rounded-lg px-1.5 py-1 text-left hover:bg-primary/10">
                <OmpathMark className="h-8 w-8 shrink-0" />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-foreground">Ask Ompath AI: “{q.trim()}”</span><span className="block truncate text-[11px] text-muted-foreground">An answer from the site's own notes. Free if it has been asked before.</span></span>
                <ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              </button>
              <div className="mt-1.5 flex flex-wrap gap-1.5 px-1">
                {[`10 mcqs on ${topic}`, `Essay questions on ${topic}`, `Explain ${topic}`].map((c) => <button key={c} type="button" onClick={() => askAi(c)} className="rounded-full border border-primary/30 bg-background px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary/10">{c.length > 44 ? `${c.slice(0, 43)}…` : c}</button>)}
              </div>
            </div>
          )}
          {readMore && (
            <div className="mx-3 mb-2">
              <button type="button" onClick={() => { setOpen(false); setQ(""); navigate(topicPath(slugFromName(topic))); }} className="flex w-full items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 px-3 py-3 text-left hover:bg-primary/15">
                <BookOpen className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-primary">Read more about “{topic}”</span><span className="block text-[11px] leading-4 text-muted-foreground">The full exam-ready page: causes, examination, investigations, management and the questions examiners ask.</span></span>
                <ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              </button>
              <button type="button" onClick={() => { setOpen(false); setQ(""); navigate(revisionPackHref(topic)); }} className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-full border border-border px-4 text-xs font-semibold text-foreground transition hover:border-primary/50 hover:text-primary">
                <BookMarked className="h-4 w-4" /> Open Revision Pack for “{topic}”
              </button>
            </div>
          )}
          {topicHits.length > 0 && (
            <div className="mx-3 mb-2">
              <p className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Topic page</p>
              {topicHits.map((t) => (
                <VisualTopicResult
                  key={t.s}
                  item={t}
                  onOpen={() => { setOpen(false); setQ(""); navigate(topicPath(t.s)); }}
                  onRevision={() => { setOpen(false); setQ(""); navigate(revisionPackHref(t.n, t.c)); }}
                />
              ))}
            </div>
          )}
          {q.trim().length >= 3 && topicHits.length === 0 && <div className="px-4 pb-1 pt-3" onClick={() => { setOpen(false); setQ(""); }}><DidYouMean query={q} /></div>}
          {q.trim().length < 2 ? null : searched && flat.length === 0 ? (
            <div className="px-4 py-6 text-center">
              {<><p className="text-sm font-semibold text-foreground">Nothing found for “{q}”</p>
              <p className="mt-1 text-xs text-muted-foreground">Check the spelling, or try a broader word.</p></>}
              <button type="button" onClick={() => { setOpen(false); navigate(`/search?q=${encodeURIComponent(q.trim())}`); }} className="mt-3 text-xs font-bold text-primary hover:underline">Search inside every note →</button>
            </div>
          ) : (
            groups.map((g) => (
              <div key={g.group} className="mb-1">
                <p className="px-4 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{g.group}</p>
                {g.rows.map((h) => {
                  idx += 1;
                  const i = idx;
                  return (
                    <button
                      key={h.key}
                      type="button"
                      data-idx={i}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(h)}
                      className={`group flex w-full items-center gap-3 px-4 py-2 text-left transition-colors ${i === active ? "bg-primary/10" : ""}`}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10"><HitIcon hit={h} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-foreground"><Highlight text={h.title} query={q} /></span>
                        <span className="block truncate text-[11px] text-muted-foreground">{h.subtitle}</span>
                      </span>
                      <ArrowRight className={`h-4 w-4 shrink-0 text-primary transition-transform ${i === active ? "translate-x-0.5" : "opacity-40"}`} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-2 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-3"><span><kbd className="font-bold">↑↓</kbd> move</span><span className="flex items-center gap-1"><CornerDownLeft className="h-3 w-3" /> open</span><span className="hidden sm:inline"><kbd className="font-bold">⇧↵</kbd> ask AI</span></span>
          {q.trim().length >= 2 && <button type="button" onClick={() => { setOpen(false); navigate(`/search?q=${encodeURIComponent(q.trim())}`); }} className="font-bold text-primary hover:underline">All results &amp; inside notes →</button>}
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}

