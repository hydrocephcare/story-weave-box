import { FormEvent, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, BookMarked, Sparkles } from "lucide-react";
import { topicPath, useTopicIndex } from "@/lib/topics";
import { openAI } from "@/lib/aiEvents";
import { useSmartSearch } from "@/hooks/useSmartSearch";
import { groupSiteHits, type SiteHit } from "@/lib/siteSearch";
import { CONTENT_TYPES } from "@/lib/academic";
import { useAccess } from "@/lib/access";
import { useAuth } from "@/hooks/useAuth";
import { signInAt } from "@/lib/member";
import { askable, cachedAnswer, FREE_PER_DAY, streamQuickAnswer, usedToday } from "@/lib/quickAnswer";
import { Answer } from "@/components/ai/AnswerText";
import { Skeleton } from "@/components/ui/skeleton";
import Highlight from "@/components/Highlight";
import { HitIcon } from "@/components/HitIcon";
import { cn } from "@/lib/utils";
import { trackEngagement } from "@/lib/analytics";
import { findExactTopicMatch, matchTopicIndex } from "@/lib/topicSearchMatch";
import { parseTopicIntentAnswer } from "@/lib/topicIntentAnswer";
import { usePictures, type Picture } from "@/lib/pictures";
import PictureThumb from "@/components/PictureThumb";
import PageBand from "@/components/PageBand";
const YEARS = [1, 2, 3, 4, 5, 6];
const POPULAR = ["Malaria", "Tuberculosis", "Heart failure", "Diabetes mellitus", "Preeclampsia", "Neonatal jaundice", "Anaemia", "Acute abdomen"];
const BROWSE = [["Topics A to Z", "/topics"], ["Notes", "/blog"], ["MCQs", "/mcqs"], ["Past papers", "/papers"], ["Flashcards", "/flashcards"], ["Books", "/books"]] as const;
/** Text found inside a note still carries its markdown: take the marks out. */
const readable = (t: string) => t.replace(/\\n/g, " ").replace(/[#*_`|]+/g, " ").replace(/\s+/g, " ").trim();
const revisionPackHref = (topicName: string, category?: string, selectedYear?: string) => {
  const params = new URLSearchParams({ topic: topicName });
  const yearMatch = category?.match(/year\s*(\d)/i)?.[1];
  const yearValue = yearMatch || selectedYear;
  if (yearValue) params.set("year", yearValue);
  if (category) params.set("unit", category);
  return `/revision-pack?${params.toString()}`;
};

/** A topic page that matches the search: its own picture, its name and what is on it. */
function TopicMatch({ item, picture, revisionHref }: { item: { s: string; n: string; c: string; d: number; q: number }; picture: Picture | null; revisionHref: string }) {
  return (
    <li className="flex items-center gap-4 py-2">
      <PictureThumb picture={picture} title={`${item.n} ${item.c}`} className="h-20 w-28" />
      <span className="min-w-0">
        <Link data-no-peek to={topicPath(item.s)} className="block font-semibold leading-snug hover:text-primary">{item.n}</Link>
        <span className="mt-0.5 block text-xs text-muted-foreground">{item.d > 0 ? `${item.d} related pages${item.q ? `, ${item.q} questions` : ""}` : item.c}</span>
        <Link to={revisionHref} className="mt-1 inline-block text-xs font-semibold text-primary hover:underline">Revision pack</Link>
      </span>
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
  const exactQueryTopic = topicIndex ? findExactTopicMatch(q, topicIndex) : null;
  const aiValidatedTopic = intent.topic && topicIndex ? findExactTopicMatch(intent.topic, topicIndex) : null;
  const targetTopic = exactQueryTopic ?? (!intent.notMedical ? matchedTopic ?? aiValidatedTopic : null);
  return (
    <section aria-label="Quick answer" className="mb-10 border-l-[3px] border-primary pl-5">
      <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Sparkles className="h-4 w-4" aria-hidden /> Quick answer</p>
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
  // the kind of result that fits best stands first: a search for a scholarship opens with the scholarships
  const groups = useMemo(() => { const g = groupSiteHits(hits), best = (x: { rows: SiteHit[] }) => Math.max(...x.rows.map((r) => r.score)); return g.map((x, i) => ({ x, v: best(x) - i * 3 })).sort((a, b) => b.v - a.v).map(({ x }) => x); }, [hits]);
  const topicIndex = useTopicIndex();
  // Literal query has priority. Parsed intent is only a fallback and must still resolve to a real published topic.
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
  const { user, loading: checking } = useAuth(), guest = !user && !checking, toSignIn = signInAt(`/search?q=${encodeURIComponent(q.trim())}`);
  const hasFilters = year || contentType;
  const pictures = usePictures("topic");
  const [only, setOnly] = useState("");
  const shown = groups.some((g) => g.group === only) ? groups.filter((g) => g.group === only) : groups;
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  return (
    <main className="pb-20">
      <Helmet><title>Search Medical Study Resources | Ompath Study</title><meta name="robots" content="noindex,follow" /></Helmet>
      <form onSubmit={onSubmit} role="search">
        <PageBand
          title="Search"
          lead="Topics, notes, questions, health news, medicines, past papers and events, all in one place."
          search={{ value: q, onChange: setQ, placeholder: "Try malaria, anaemia or scholarship", id: "global-search-input", inputRef: box }}
          tabs={[{ value: null, label: "All years" }, ...YEARS.map((y) => ({ value: y, label: `Year ${y}` }))]}
          tab={year ? Number(year) : null}
          onTab={(v) => setYear(v ? String(v) : "")}
        />
        <button type="submit" className="sr-only">Search</button>
      </form>
      {!q.trim() ? (
        <div className="mx-auto max-w-6xl px-5 pt-10">
          <h2 className="font-serif text-2xl font-bold">Often searched</h2>
          <ul className="mt-4 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-4">
            {POPULAR.map((x) => <li key={x}><button type="button" onClick={() => { setQ(x); setAsked(x); }} className="group flex w-full items-center justify-between border-b border-border py-3 text-left font-semibold hover:text-primary">{x}<ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary" aria-hidden /></button></li>)}
          </ul>
          <p className="mt-10 flex flex-wrap gap-x-7 gap-y-2 text-sm font-semibold text-primary">{BROWSE.map(([label, to]) => <Link key={to} to={to} className="hover:underline">{label}</Link>)}</p>
        </div>
      ) : (
        <div className="mx-auto max-w-6xl px-5 pt-8">
          {topicHits.length > 0 && (
            <section aria-label="Topic pages" className="mb-8">
              <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">{topicHits.map((t) => <TopicMatch key={t.s} item={t} picture={pictures?.(t.s) ?? null} revisionHref={revisionPackHref(t.n, t.c, year)} />)}</ul>
            </section>
          )}
          {related.length > 0 && <p className="mb-6 flex flex-wrap gap-x-4 gap-y-1.5 text-sm"><span className="text-muted-foreground">Related</span>{related.map((x) => <button key={x} type="button" onClick={() => setQ(x)} className="font-semibold text-primary hover:underline">{x}</button>)}</p>}
          <div className="min-w-0">
            <div className="mb-8 flex items-end gap-6 border-b-2 border-foreground/80">
              <div className="flex min-w-0 flex-1 gap-5 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Kind of result">
                {[["", "Everything", hits.length] as const, ...groups.map((g) => [g.group, g.group, g.rows.length] as const)].map(([value, label, n]) => {
                  const on = value ? only === value : shown.length === groups.length;
                  return <button key={label} type="button" aria-pressed={on} onClick={() => setOnly(value)} className={cn("-mb-px shrink-0 border-b-[3px] pb-2 text-sm font-semibold", on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{label} <span className="font-normal text-muted-foreground">{n}</span></button>;
                })}
              </div>
              <select value={contentType} onChange={(e) => setContentType(e.target.value)} aria-label="Filter by type" className="mb-1.5 max-w-[9rem] shrink-0 rounded-md border border-border bg-background px-2 py-1.5 text-sm font-semibold">
                <option value="">Any type</option>
                {CONTENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            {parsed && searched && ((parsed.topic && parsed.topic.toLowerCase() !== q.trim().toLowerCase()) || parsed.year) && (
              <p className="mb-6 text-sm text-muted-foreground">Showing results for <strong className="text-foreground">{parsed.topic}</strong>{parsed.year && !year ? <> in <strong className="text-foreground">Year {parsed.year}</strong></> : null}</p>
            )}
            {user && <QuickAnswer q={asked} hits={hits} ready={searched && !loading} matchedTopic={topicHits[0] ?? null} topicIndex={topicIndex} />}
            {loading && !hits.length ? (
              <div className="space-y-8">{[1, 2].map((g) => <div key={g}><Skeleton className="mb-3 h-7 w-40" /><Skeleton className="mb-2 h-5 w-full" /><Skeleton className="mb-2 h-5 w-5/6" /></div>)}</div>
            ) : searched && hits.length === 0 ? (
              <div>
                <p className="font-serif text-2xl font-bold">{topicHits.length ? `No notes or questions on “${q}” yet` : `Nothing found for “${q}”`}{hasFilters ? " with these filters" : ""}</p>
                <p className="mt-2 text-[16px] text-muted-foreground">{topicHits.length ? "Open the topic page to read about it" : "Try a broader medical term or a course code"}{hasFilters ? <>, or <button type="button" onClick={() => { setYear(""); setContentType(""); }} className="font-semibold text-primary hover:underline">clear the filters</button></> : topicHits.length ? "" : ", or check the spelling"}.</p>
              </div>
            ) : (
              <div className="space-y-12">
                {shown.map(({ group, rows }) => (
                  <section key={group}>
                    <h2 className="font-serif text-2xl font-bold text-foreground">{group}</h2>
                    <ul className="mt-2 grid gap-x-12 border-t border-border md:grid-cols-2">
                      {rows.slice(0, guest ? 3 : only === group ? 40 : 8).map((h) => (
                        <li key={h.key} className="border-b border-border">
                          <Link to={h.href} data-no-peek={h.href.startsWith("/topic/") ? "" : undefined} className="group flex min-w-0 items-start gap-3 py-3.5">
                            <span className="mt-0.5 shrink-0 text-primary"><HitIcon hit={h} /></span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-base font-semibold leading-snug text-foreground group-hover:text-primary"><Highlight text={h.title} query={q} /></span>
                              <span className="mt-0.5 block text-xs text-muted-foreground">{h.subtitle}</span>
                              {h.snippet && <span className="mt-1.5 line-clamp-2 block text-sm leading-relaxed text-foreground/70"><Highlight text={readable(h.snippet)} query={q} /></span>}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                    {guest && rows.length > 3 && <a href={toSignIn} className="mt-3 inline-flex min-h-[2.75rem] items-center gap-1.5 text-base font-semibold text-primary hover:underline">Sign in to see all {rows.length} <ArrowRight className="h-4 w-4" aria-hidden /></a>}
                    {!guest && only !== group && rows.length > 8 && <button type="button" onClick={() => { setOnly(group); scrollTo({ top: 0 }); }} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">All {rows.length} in {group} <ArrowRight className="h-4 w-4" aria-hidden /></button>}
                  </section>
                ))}
                {deepLoading && <p className="text-sm text-muted-foreground">Still searching inside the notes…</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
