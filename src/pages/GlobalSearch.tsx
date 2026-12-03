import { FormEvent, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, BookOpen, BookMarked, Search, Sparkles } from "lucide-react";
import { topicPath, useTopicIndex } from "@/lib/topics";
import { openAI } from "@/lib/aiEvents";
import { useSmartSearch } from "@/hooks/useSmartSearch";
import { groupSiteHits, type SiteHit } from "@/lib/siteSearch";
import { CONTENT_TYPES } from "@/lib/academic";
import { useAccess } from "@/lib/access";
import { askable, cachedAnswer, FREE_PER_DAY, streamQuickAnswer, usedToday } from "@/lib/quickAnswer";
import { Answer } from "@/components/ai/AnswerText";
import { Skeleton } from "@/components/ui/skeleton";
import Highlight from "@/components/Highlight";
import { HitIcon } from "@/components/HitIcon";
import HeroAurora from "@/components/HeroAurora";
import { cn } from "@/lib/utils";
import { trackEngagement } from "@/lib/analytics";
import { findExactTopicMatch, matchTopicIndex } from "@/lib/topicSearchMatch";
import { parseTopicIntentAnswer } from "@/lib/topicIntentAnswer";
import { useWebMedia } from "@/lib/webMedia";
const YEARS = [1, 2, 3, 4, 5, 6];
const revisionPackHref = (topicName: string, category?: string, selectedYear?: string) => {
  const params = new URLSearchParams({ topic: topicName });
  const yearMatch = category?.match(/year\s*(\d)/i)?.[1];
  const yearValue = yearMatch || selectedYear;
  if (yearValue) params.set("year", yearValue);
  if (category) params.set("unit", category);
  return `/revision-pack?${params.toString()}`;
};

/** Image-led topic match for the full search page. */
function VisualTopicSearchResult({ item, revisionHref }: { item: { s: string; n: string; c: string; d: number; q: number; i: number }; revisionHref: string }) {
  const media = useWebMedia(item.n);
  const image = media?.hero ?? media?.more?.[0] ?? null;
  return (
    <li className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <Link data-no-peek to={topicPath(item.s)} className="group flex items-center gap-3 p-3 transition hover:bg-primary/5">
        {image ? <img src={image.u} alt={image.title || item.n} loading="lazy" decoding="async" className="h-20 w-24 shrink-0 rounded-xl bg-white object-contain p-1 sm:h-24 sm:w-32" /> : <span className="flex h-20 w-24 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:h-24 sm:w-32"><BookOpen className="h-7 w-7" /></span>}
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-primary">Topic match</span>
          <span className="mt-1 block font-serif text-xl font-bold leading-tight group-hover:text-primary">{item.n}</span>
          <span className="mt-1 block text-xs text-muted-foreground">{item.d > 0 ? item.d + " related pages" + (item.q ? " · " + item.q + " questions" : "") : "New topic page · clinical revision"}{item.i ? " · " + item.i + " images" : ""}</span>
          <span className="mt-1.5 block text-xs font-bold text-primary">Open full topic →</span>
        </span>
      </Link>
      {image && <p className="border-t border-border px-3 py-1.5 text-[10px] text-muted-foreground"><a href={image.page} target="_blank" rel="noreferrer" className="hover:underline">{image.credit} · {image.licence}</a></p>}
      <div className="px-3 pb-2"><Link to={revisionHref} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-foreground/75 hover:bg-muted hover:text-primary"><BookMarked className="h-3.5 w-3.5" /> Open Revision Pack</Link></div>
    </li>
  );
}

/** A short answer to what was searched, written from the site's own results first. Asked once per search, remembered for the session. */
function QuickAnswer({ q, hits, ready, matchedTopic, topicIndex }: { q: string; hits: SiteHit[]; ready: boolean; matchedTopic: { s: string; n: string; c: string } | null; topicIndex: { s: string; n: string; c: string; a?: string[] }[] | null }) {
  const { hasPass } = useAccess();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "limit" | "off">("idle");
  const done = useRef("");
  useEffect(() => {
    const query = q.trim();
    if (!ready || !askable(query)) return;
    const cached = cachedAnswer(query);
    if (cached) { done.current = query; setText(cached); setState("done"); return; }
    if (done.current === query) return;
    if (!hasPass && usedToday() >= FREE_PER_DAY) { done.current = query; setText(""); setState("limit"); return; }
    const ctl = new AbortController();
    setText(""); setState("busy");
    streamQuickAnswer(query, hits, ctl.signal, (value) => {
      if (!ctl.signal.aborted) setText(value);
    }).then((answer) => {
      if (!ctl.signal.aborted) {
        if (answer.trim()) { done.current = query; setState("done"); }
        else setState("off");
      }
    }).catch((e) => { if ((e as Error).name !== "AbortError") setState("off"); });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, ready]);
  if (state === "idle" || state === "off") return null;
  const intent = parseTopicIntentAnswer(text);
  // Deterministic matches always win. AI may only supply a fallback when its canonical topic exactly matches a published title or approved alias.
  const exactQueryTopic = topicIndex ? findExactTopicMatch(q, topicIndex) : null;
  const aiValidatedTopic = intent.topic && topicIndex ? findExactTopicMatch(intent.topic, topicIndex) : null;
  const targetTopic = exactQueryTopic ?? (!intent.notMedical ? matchedTopic ?? aiValidatedTopic : null);
  return (
    <section aria-label="Quick answer" className="mt-8">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary"><Sparkles className="h-4 w-4" aria-hidden /> Ompath AI · topic check</p>
      {state === "limit" ? (
        <p className="mt-2 text-[15px] text-muted-foreground">You have used today's free quick answers. Existing site results are still available below.</p>
      ) : !text ? (
        <div className="mt-3 space-y-2.5" role="status" aria-label="Checking the term with Ompath AI"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-3/4" /></div>
      ) : (
        <div className="mt-3 max-w-[68ch] text-foreground/90"><Answer text={intent.answer || text} /></div>
      )}
      {state === "done" && targetTopic && (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link data-no-peek to={topicPath(targetTopic.s)} className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:underline">
            Open the full page for {targetTopic.n} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <Link to={revisionPackHref(targetTopic.n, targetTopic.c)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
            Open Revision Pack <BookMarked className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      )}
      {state === "done" && (
        <button type="button" onClick={() => openAI(q.trim())} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-primary">
          Continue in the chat
        </button>
      )}
    </section>
  );
}
/** /search: a quick answer first, then the topic page, then everything the site has, flowing down the page. */
export default function GlobalSearch() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") || "");
  const deferredQuery = useDeferredValue(q);
  const [asked, setAsked] = useState(params.get("q") || "");
  const [searchSubmitVersion, setSearchSubmitVersion] = useState(0);
  const [year, setYear] = useState(params.get("year") || "");
  const [contentType, setContentType] = useState(params.get("type") || "");
  const opts = useMemo(() => ({ year: year || undefined, contentType: contentType || undefined }), [year, contentType]);
  const { hits, related, loading, deepLoading, searched, parsed } = useSmartSearch(deferredQuery, opts);
  const groups = useMemo(() => groupSiteHits(hits), [hits]);
  const topicIndex = useTopicIndex();
  // Literal query has priority. Parsed intent is only a fallback and must still
  // resolve to a real published topic; it can never create a destination slug.
  const literalTopicHits = useMemo(() => {
    if (deferredQuery.trim().length < 2 || !topicIndex) return [];
    return matchTopicIndex(deferredQuery, topicIndex, 3);
  }, [deferredQuery, topicIndex]);
  const parsedTopicHits = useMemo(() => {
    const candidate = parsed?.topic?.trim() ?? "";
    if (candidate.length < 2 || !topicIndex) return [];
    return matchTopicIndex(candidate, topicIndex, 3);
  }, [parsed?.topic, topicIndex]);
  const topicHits = literalTopicHits.length ? literalTopicHits : parsedTopicHits;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const trimmed = q.trim();
      const next: Record<string, string> = {};
      if (trimmed) next.q = trimmed;
      if (year) next.year = year;
      if (contentType) next.type = contentType;
      setParams(next, { replace: true });
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, year, contentType]);
  // the quick answer is asked when the search is submitted, or after a pause in typing: never on every key
  useEffect(() => { const t = setTimeout(() => setAsked(q.trim()), 2500); return () => clearTimeout(t); }, [q]);
  const onSubmit = (e?: FormEvent) => { e?.preventDefault(); const term = q.trim(); setAsked(term); setSearchSubmitVersion((v) => v + 1); };
  useEffect(() => {
    const term = asked.trim();
    if (searchSubmitVersion === 0 || !term || term.length < 2 || !searched || loading || deferredQuery.trim() !== term) return;
    void trackEngagement("search", { query: term, results_count: hits.length });
  }, [searchSubmitVersion, asked, searched, loading, deferredQuery, hits.length]);
  const hasFilters = year || contentType;
  const chip = (on: boolean) => cn("h-9 shrink-0 rounded-full border px-4 text-sm font-semibold transition", on ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/60");
  return (
    <main>
      <Helmet><title>Search Medical Study Resources | Ompath Study</title><meta name="robots" content="noindex,follow" /></Helmet>
      <header className="relative isolate overflow-hidden">
        <HeroAurora about={deferredQuery} year={year ? Number(year) : null} />
        <div className="mx-auto max-w-3xl px-5 pb-9 pt-9 sm:pt-14">
          <h1 className="font-serif text-4xl font-bold leading-tight text-foreground sm:text-5xl">Search</h1>
          <p className="mt-2 text-[16px] text-foreground/70">Notes, the text inside them, library files, outline topics and topic pages.</p>
          <form onSubmit={onSubmit} className="mt-6">
            <div className="flex items-center gap-2 rounded-full border border-border bg-background/90 pl-5 pr-1.5 shadow-sm focus-within:border-primary">
              <label htmlFor="global-search-input" className="sr-only">Search the site</label>
              <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <input id="global-search-input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 bg-transparent py-3.5 text-base outline-none" placeholder="Try TB, anaemia, MBMM3333" />
              <button type="submit" aria-label="Search" className="flex h-11 shrink-0 items-center rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground">{loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/40 border-t-primary-foreground" /> : "Search"}</button>
            </div>
            <div className="-mx-5 mt-4 flex items-center gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Filter by year">
              <button type="button" className={chip(!year)} onClick={() => setYear("")}>All years</button>
              {YEARS.map((y) => <button key={y} type="button" className={chip(year === String(y))} onClick={() => setYear(year === String(y) ? "" : String(y))}>Year {y}</button>)}
            </div>
            <div className="-mx-5 mt-2 flex items-center gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Filter by kind">
              <button type="button" className={chip(!contentType)} onClick={() => setContentType("")}>Everything</button>
              {CONTENT_TYPES.map((t) => <button key={t} type="button" className={chip(contentType === t)} onClick={() => setContentType(contentType === t ? "" : t)}>{t}</button>)}
            </div>
          </form>
        </div>
      </header>
      <div className="mx-auto max-w-3xl px-5 pb-16">
        {parsed && searched && (parsed.topic && parsed.topic.toLowerCase() !== q.trim().toLowerCase() || parsed.year) && (
          <p className="mt-6 text-sm text-muted-foreground">Showing results for <strong className="text-foreground">{parsed.topic}</strong>{parsed.year && !year ? <> in <strong className="text-foreground">Year {parsed.year}</strong></> : null}</p>
        )}
        <QuickAnswer q={asked} hits={hits} ready={searched && !loading} matchedTopic={topicHits[0] ?? null} topicIndex={topicIndex} />
        {topicHits.length > 0 && (
          <section className="mt-8" aria-label="Topic pages">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Best matching published topics</p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {topicHits.map((t) => (
                <VisualTopicSearchResult key={t.s} item={t} revisionHref={revisionPackHref(t.n, t.c, year)} />
              ))}
            </ul>
          </section>
        )}
        {related.length > 0 && (
          <p className="mt-6 flex flex-wrap items-center gap-2 text-sm"><span className="text-muted-foreground">Related:</span>{related.map((x) => <button key={x} type="button" onClick={() => setQ(x)} className="rounded-full border border-border px-3 py-1 font-semibold hover:border-primary/60 hover:text-primary">{x}</button>)}</p>
        )}
        {loading && !hits.length ? (
          <div className="mt-10 space-y-8">{[1, 2].map((g) => <div key={g}><Skeleton className="mb-3 h-7 w-40" /><Skeleton className="mb-2 h-5 w-full" /><Skeleton className="mb-2 h-5 w-5/6" /></div>)}</div>
        ) : searched && hits.length === 0 && topicHits.length > 0 ? null : searched && hits.length === 0 ? (
          <div className="mt-12">
            <p className="font-serif text-2xl font-bold">Nothing found for “{q}”{hasFilters ? " with these filters" : ""}</p>
            <p className="mt-2 text-[16px] text-muted-foreground">Try a broader medical term or a course code{hasFilters ? <>, or <button type="button" onClick={() => { setYear(""); setContentType(""); }} className="font-semibold text-primary hover:underline">clear the filters</button></> : ", or check the spelling"}.</p>
          </div>
        ) : searched ? (
          <div className="mt-10 space-y-12">
            <p className="text-xs font-semibold text-muted-foreground">{hits.length} result{hits.length === 1 ? "" : "s"}{deepLoading ? " · still searching inside notes…" : ""}</p>
            {groups.map(({ group, rows }) => (
              <section key={group}>
                <h2 className="font-serif text-2xl font-bold text-foreground sm:text-[1.9rem]">{group} <span className="text-sm font-semibold text-muted-foreground">{rows.length}</span></h2>
                <ul className="mt-3 space-y-1">
                  {rows.slice(0, 40).map((h) => (
                    <li key={h.key}>
                      <Link to={h.href} data-no-peek={h.href.startsWith("/topic/") ? "" : undefined} className="group flex min-w-0 items-start gap-3 py-3">
                        <span className="mt-0.5 shrink-0 text-primary"><HitIcon hit={h} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 block text-[17px] font-semibold leading-snug text-foreground group-hover:text-primary"><Highlight text={h.title} query={q} /></span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">{h.subtitle}</span>
                          {h.snippet && <span className="mt-1.5 line-clamp-2 block text-[14px] leading-relaxed text-foreground/70"><Highlight text={h.snippet} query={q} /></span>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <p className="mt-12 text-muted-foreground">Search every note, library file, outline topic and page at once. Press Ctrl K from any page.</p>
        )}
      </div>
    </main>
  );
}