import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Gamepad2, Star } from "lucide-react";
import PageBand from "@/components/PageBand";
import PictureRow, { MoreButton, rowGrid } from "@/components/PictureRow";
import { siteRows } from "@/lib/site-data";
import { usePictures } from "@/lib/pictures";
import { buildFlashcardPath, getCategoryDisplayName } from "@/lib/store";
import { updateMetaTags } from "@/lib/seo";
import { useScopedYear, yearOfCategory } from "@/hooks/useMyYear";
import { visibleToYear } from "@/lib/noteRank";
import { useDueCount, useMyDecks } from "@/lib/myDecks";
import WeeklyReport from "@/components/WeeklyReport";
import { DAILY_GOAL, doneToday, lastDays, starredKeys, streak } from "@/lib/deckStats";
import { cleanTopicTitle } from "../../supabase/functions/_shared/topicTitle.js";

interface Row { id: string; title: string; slug: string | null; category: string; created_at: string; card_count: number }

const name = (t: string) => cleanTopicTitle(String(t).replace(/\s*[:—–-]?\s*Flashcards?$/i, "").replace(/(?:,|\s+(?:and|of|the|with|&))+\s*$/i, ""));
const progressOf = (id: string): { pos: number; known: number; total: number } | null => {
  try { const s = JSON.parse(localStorage.getItem(`deck:${id}`) || "null"); return s && Array.isArray(s.order) ? { pos: s.pos, known: (s.known || []).length, total: s.order.length } : null; } catch { return null; }
};

/** Flashcards: first the decks for what you have read, then your year's decks by unit, flat and quick to scan. */
export default function Flashcards() {
  const { year } = useScopedYear();
  const mine = useMyDecks();
  const due = useDueCount();
  const pictures = usePictures("flashcard");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [unit, setUnit] = useState("");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(40);

  useEffect(() => {
    updateMetaTags({ title: "Flashcards", description: "Flashcards made from the Ompath Study notes: flip, swipe and revise by unit. A deck is made for every note you read." });
    let on = true;
    void siteRows("flashcard_sets", "id,title,slug,category,created_at,cards__len").then((data) => { if (!on) return; setFailed(!data?.length); setRows((data ?? []).map((r) => ({ ...r, category: r.category || "Uncategorized", card_count: Number(r.cards__len) || 0 }))); });
    return () => { on = false; };
  }, []);

  const inYear = useMemo(() => (rows ?? []).filter((r) => visibleToYear(r.category, year)), [rows, year]);
  const units = useMemo(() => { const m = new Map<string, number>(); for (const r of inYear) { const u = getCategoryDisplayName(r.category); m.set(u, (m.get(u) ?? 0) + 1); } return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([n]) => n); }, [inYear]);
  const needles = q.toLowerCase().split(/\s+/).filter(Boolean);
  const searching = needles.length > 0;
  const list = useMemo(() => inYear
    .filter((r) => (!unit || getCategoryDisplayName(r.category) === unit) && needles.every((w) => `${name(r.title)} ${getCategoryDisplayName(r.category)}`.toLowerCase().includes(w)))
    .sort((a, b) => getCategoryDisplayName(a.category).localeCompare(getCategoryDisplayName(b.category)) || name(a.title).localeCompare(name(b.title), undefined, { sensitivity: "base", numeric: true })), [inYear, unit, q]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of list.slice(0, shown)) { const u = getCategoryDisplayName(r.category); (m.get(u) ?? m.set(u, []).get(u)!).push(r); }
    return [...m.entries()];
  }, [list, shown]);

  const row = (r: { id: string; title: string; slug: string | null; category: string; card_count?: number }) => {
    const p = progressOf(r.id);
    const done = p && p.total > 0 && p.pos >= p.total && p.known >= p.total;
    const detail = [getCategoryDisplayName(r.category), r.card_count ? `${r.card_count} cards` : "", p && p.pos > 0 && !done ? `you are on card ${Math.min(p.pos + 1, p.total)}` : ""].filter(Boolean).join(" · ");
    return <li key={r.id} className="min-w-0"><PictureRow to={buildFlashcardPath({ id: r.id, title: r.title, slug: r.slug })} title={name(r.title)} detail={detail} picture={pictures?.(r.id) ?? null} iconFrom={`${r.category} ${r.title}`} end={done ? <Check className="h-5 w-5 shrink-0 text-primary" aria-label="Finished" /> : undefined} /></li>;
  };
  const starred = starredKeys().size, run = streak(), week = lastDays();
  const most = Math.max(DAILY_GOAL, ...week.map((d) => d.count));

  return (
    <div>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Flashcards" }]}
        title="Flashcards"
        lead="Tap a card to turn it, swipe for the next. Cards you miss come back sooner."
        search={{ value: q, onChange: (v) => { setQ(v); setShown(40); }, placeholder: "Search a topic, for example asthma" }}
        aside={
          <Link to="/flashcards/today" className="group flex w-full items-center gap-4 rounded-xl bg-white/10 px-5 py-4 hover:bg-white/15 sm:w-80">
            <span className="min-w-0 flex-1"><span className="block text-lg font-bold">{due > 0 ? `${due} card${due === 1 ? "" : "s"} due today` : "Today's cards"}</span><span className="block text-sm text-white/75">{doneToday()} of {DAILY_GOAL} done{run > 0 ? ` · ${run} day streak` : ""}</span></span>
            <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        }
      />
      <div className="mx-auto max-w-6xl px-5 py-7 sm:py-10">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-[15px]">
          <Link to="/friend-zone" className="inline-flex items-center gap-2 font-semibold text-primary hover:underline"><Gamepad2 className="h-5 w-5" aria-hidden /> Play the cards as a game</Link>
          <Link to="/review" className="font-semibold text-primary hover:underline">Cards you made</Link>
          {starred > 0 && <Link to="/flashcards/today?starred=1" className="inline-flex items-center gap-2 font-semibold text-primary hover:underline"><Star className="h-5 w-5" aria-hidden /> Revise {starred} starred</Link>}
        </div>
        {week.some((d) => d.count > 0) && (
          <div className="mt-6 flex h-16 max-w-md items-end gap-2" aria-label="Cards studied in the last 7 days">
            {week.map((d, i) => <div key={i} className="flex flex-1 flex-col items-center gap-1"><div className="w-full rounded-t bg-primary/70" style={{ height: `${Math.max(d.count ? 6 : 2, (d.count / most) * 40)}px`, opacity: d.count ? 1 : 0.3 }} title={`${d.count} cards`} /><span className="text-xs text-muted-foreground">{d.label}</span></div>)}
          </div>
        )}
        <WeeklyReport className="mt-6" />

        {mine && mine.length > 0 && !searching && (
          <section className="mt-9" aria-label="From what you read">
            <h2 className="font-serif text-2xl font-bold">From the notes you read</h2>
            <ul className={`mt-1 ${rowGrid}`}>{mine.slice(0, 6).map((d) => row({ ...d, card_count: (rows ?? []).find((r) => r.id === d.id)?.card_count }))}</ul>
          </section>
        )}

        <section className="mt-9" aria-label="All decks">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-serif text-2xl font-bold">{searching ? "Decks found" : year ? `Year ${year} decks` : "All decks"} {rows && <span className="font-sans text-base font-normal text-muted-foreground">{list.length}</span>}</h2>
            {units.length > 1 && <select value={unit} onChange={(e) => { setUnit(e.target.value); setShown(40); }} aria-label="Unit" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm sm:w-72"><option value="">All subjects</option>{units.map((u) => <option key={u} value={u}>{u}</option>)}</select>}
          </div>
          {rows === null ? <div className={`mt-4 ${rowGrid}`} aria-busy="true">{Array.from({ length: 8 }, (_, i) => <div key={i} className="flex items-center gap-3.5 border-b border-border py-3"><span className="h-14 w-14 animate-pulse rounded-lg bg-muted" /><span className="h-4 flex-1 animate-pulse rounded bg-muted" /></div>)}</div>
            : failed ? <p role="alert" className="mt-10">The decks could not be loaded. <button type="button" onClick={() => window.location.reload()} className="font-bold text-primary underline">Try again</button></p>
            : list.length === 0 ? <p className="mt-10 text-center text-muted-foreground">No deck matches that. Try a shorter word, or open a note: a deck is made from every note you read.</p>
            : groups.map(([u, items]) => (
              <div key={u} className="mt-7">
                {!unit && <h3 className="text-lg font-bold">{u}</h3>}
                <ul className={rowGrid}>{items.map((r) => row(r))}</ul>
              </div>
            ))}
          <MoreButton left={list.length - shown} onClick={() => setShown((n) => n + 40)} />
        </section>
      </div>
    </div>
  );
}
