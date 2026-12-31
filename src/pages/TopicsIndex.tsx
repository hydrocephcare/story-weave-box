import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Shuffle } from "lucide-react";
import { recentTopics, slugFromName, topicPath, useTopicIndex, type TopicIndexItem } from "@/lib/topics";
import { cn } from "@/lib/utils";

import PageBand from "@/components/PageBand";
import PictureThumb from "@/components/PictureThumb";
import { usePictures } from "@/lib/pictures";
import DidYouMean from "@/components/DidYouMean";
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const POPULAR = ["Hypertension", "Diabetes mellitus", "Pneumonia", "Heart failure", "Tuberculosis", "Malaria", "Asthma", "Anaemia"];
const letterOf = (n: string) => { const c = n.trim().charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : "#"; };

/** Small edit-distance helper for typo-tolerant topic suggestions while typing. */
function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return prev[b.length];
}

/** /topics: an A to Z directory of every subject, in plain columns like a textbook index. Search, pick a subject, or jump to a letter. */
export default function TopicsIndex() {
  const items = useTopicIndex();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const subject = params.get("subject") ?? "";
  const navigate = useNavigate();
  const recent = useMemo(() => recentTopics(), []);

  const subjects = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of items ?? []) m.set(t.c, (m.get(t.c) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);

  const needle = q.trim().toLowerCase();
  const list = useMemo(() => {
    const base = (items ?? []).filter((t) => (needle || (t.w ?? 999) >= 60) && (!subject || t.c === subject) && (!needle || t.n.toLowerCase().includes(needle) || t.a.some((a) => a.toLowerCase() === needle)));
    return needle
      ? base.sort((a, b) => Number(b.n.toLowerCase().startsWith(needle)) - Number(a.n.toLowerCase().startsWith(needle)) || b.d - a.d)
      : base.sort((a, b) => a.n.localeCompare(b.n));
  }, [items, needle, subject]);

  const groups = useMemo(() => {
    const m = new Map<string, TopicIndexItem[]>();
    for (const t of list) { const l = letterOf(t.n); if (!m.has(l)) m.set(l, []); m.get(l)!.push(t); }
    return [...m.entries()].sort((a, b) => (a[0] === "#" ? 1 : b[0] === "#" ? -1 : a[0].localeCompare(b[0])));
  }, [list]);
  const have = new Set(groups.map(([l]) => l));

  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };
  const surprise = () => { const pool = items ?? []; if (pool.length) navigate(topicPath(pool[Math.floor(Math.random() * pool.length)].s)); };
  const popular = useMemo(() => POPULAR.map((n) => (items ?? []).find((t) => t.n.toLowerCase() === n.toLowerCase())).filter(Boolean) as TopicIndexItem[], [items]);

  // Offer real topic pages as the learner types, including common spelling mistakes.
  const suggestions = useMemo(() => {
    if (needle.length < 3 || !items?.length) return [];
    const words = needle.split(/\s+/).filter((w) => w.length >= 3);
    return items.map((t) => {
      const names = [t.n, ...t.a].map((name) => name.toLowerCase());
      let score = 0;
      let matched = 0;
      for (const word of words) {
        let best = 0;
        for (const name of names) {
          if (name.includes(word)) { best = Math.max(best, 4 + word.length / 20); continue; }
          for (const candidate of name.split(/[^a-z0-9]+/).filter((w) => w.length >= 3)) {
            const distance = editDistance(word, candidate);
            const limit = word.length >= 7 ? 2 : word.length >= 4 ? 1 : 0;
            if (distance <= limit) best = Math.max(best, 2 + (word.length - distance) / Math.max(word.length, candidate.length));
          }
        }
        if (best > 0) { matched++; score += best; }
      }
      const exact = names.some((name) => name === needle) ? 100 : names.some((name) => name.startsWith(needle)) ? 20 : 0;
      return { topic: t, score: score + exact, matched };
    }).filter((x) => x.matched > 0)
      .sort((a, b) => b.matched - a.matched || b.score - a.score || b.topic.d - a.topic.d || a.topic.n.localeCompare(b.topic.n))
      .slice(0, 6)
      .map((x) => x.topic);
  }, [items, needle]);

  const pictures = usePictures("topic");
  const [picked, setLetter] = useState("A");
  const letter = have.has(picked) ? picked : groups[0]?.[0] ?? "A";

  return (
    <main className="pb-20">
      <Helmet>
        <title>Medical topics A to Z: diseases, anatomy, physiology and more | Ompath Study</title>
        <meta name="description" content="An A to Z of medical topics: diseases, anatomy, physiology, pathology, microbiology and pharmacology, each with notes, images and practice questions for medical students." />
        <link rel="canonical" href="https://www.ompathstudy.com/topics" />
      </Helmet>

      <PageBand
        title="Medical topics A to Z"
        lead="Look up a disease, a bone, a hormone or a process. Every page explains it first, then shows the notes, pictures and questions we have on it."
        search={{ value: q, onChange: (v) => set("q", v), placeholder: "Search a topic, for example nephrotic syndrome" }}
      />

      <div className="mx-auto max-w-6xl px-5">
        {needle.length >= 3 && suggestions.length > 0 && !list.length && (
          <ul className="mt-6 border-t border-border" aria-label="Suggested topics">
            {suggestions.map((t) => <li key={t.s} className="border-b border-border"><Link to={topicPath(t.s)} className="flex items-baseline justify-between gap-3 py-3 font-semibold hover:text-primary">{t.n}<span className="shrink-0 text-xs font-normal text-muted-foreground">{t.c}</span></Link></li>)}
          </ul>
        )}

        {!needle && !subject && popular.length > 0 && (
          <section className="pt-8" aria-label="Most read topics">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-serif text-2xl font-bold">Most read</h2>
              <button type="button" onClick={surprise} className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"><Shuffle className="h-4 w-4" aria-hidden /> Surprise me</button>
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
              {popular.map((t) => (
                <li key={t.s}><Link to={topicPath(t.s)} className="group block">
                  <PictureThumb picture={pictures?.(t.s) ?? null} title={`${t.n} ${t.c}`} size={500} className="aspect-[4/3] w-full rounded-xl" />
                  <span className="mt-2 block font-semibold leading-snug group-hover:text-primary">{t.n}</span>
                  <span className="block text-xs text-muted-foreground">{t.c}</span>
                </Link></li>
              ))}
            </ul>
            {recent.length > 0 && <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"><span className="text-muted-foreground">You looked at</span>{recent.slice(0, 6).map((r) => <Link key={r.s} to={topicPath(r.s)} className="font-semibold text-primary hover:underline">{r.n}</Link>)}</p>}
          </section>
        )}

        <div className="mt-10 flex gap-5 overflow-x-auto border-b-2 border-foreground/80 [scrollbar-width:none]" role="group" aria-label="Subject">
          {[["", "All subjects"] as const, ...subjects.map(([s]) => [s, s] as const)].map(([val, label]) => (
            <button key={val || "all"} type="button" aria-pressed={subject === val} onClick={() => set("subject", subject === val ? "" : val)}
              className={cn("-mb-px shrink-0 border-b-[3px] pb-2.5 text-sm font-semibold", subject === val ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{label}</button>
          ))}
        </div>

        {!needle && (
          <nav aria-label="Letter" className="sticky top-14 z-10 flex gap-0.5 overflow-x-auto bg-background py-3 [scrollbar-width:none] lg:justify-between">
            {LETTERS.map((l) => have.has(l)
              ? <button key={l} type="button" aria-pressed={letter === l} onClick={() => { setLetter(l); document.getElementById("letters")?.scrollIntoView({ block: "start" }); }} className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base font-bold", letter === l ? "bg-[hsl(var(--ink))] text-white" : "text-primary hover:bg-primary/10")}>{l}</button>
              : <span key={l} className="flex h-9 w-9 shrink-0 items-center justify-center text-base text-muted-foreground/40" aria-hidden>{l}</span>)}
          </nav>
        )}

        {items === null && <div className="mt-8 space-y-3">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-6 w-2/3 animate-pulse rounded bg-muted" />)}</div>}

        {items && list.length === 0 && (
          <div className="mt-10 max-w-xl">
            <p className="font-serif text-2xl font-bold">{q.trim() ? <>Looking for “{q}”?</> : "The list did not load."}</p>
            <DidYouMean query={q} className="mt-4" />
            <p className="mt-4 text-base text-muted-foreground">{!q.trim() ? "Please check your connection and open this page again, or search the whole site." : "Open its page to read the overview, causes, tests and management, or search the notes for it."}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              {slugFromName(q).length >= 3 && <Link to={topicPath(slugFromName(q))} className="rounded-full bg-primary px-6 py-3 text-base font-bold text-primary-foreground">Open the page on {q}</Link>}
              <Link to={`/search?q=${encodeURIComponent(q)}`} className="rounded-full border border-border px-6 py-3 text-base font-bold hover:border-primary/60">Search the whole site</Link>
            </div>
          </div>
        )}

        {needle && list.length > 0 && (
          <ul className="mt-6 divide-y divide-border border-y border-border">
            {list.slice(0, 80).map((t) => (
              <li key={t.s}><Link to={topicPath(t.s)} className="group flex items-baseline justify-between gap-4 py-3.5">
                <span className="min-w-0"><span className="text-lg font-semibold text-foreground group-hover:text-primary">{t.n}</span>{t.a.length > 0 && <span className="ml-2 text-sm text-muted-foreground">{t.a.join(", ")}</span>}</span>
                <span className="shrink-0 text-sm text-muted-foreground">{t.c}</span>
              </Link></li>
            ))}
          </ul>
        )}

        {/* every letter stays in the page for search engines; only the chosen one is open, so the page is short */}
        <div id="letters" className="scroll-mt-28">
          {!needle && groups.map(([l, ts]) => (
            <section key={l} hidden={l !== letter} className="pt-3">
              <h2 className="font-serif text-3xl font-bold">{l} <span className="font-sans text-sm font-normal text-muted-foreground">{ts.length} topics</span></h2>
              <ul className="mt-3 columns-1 gap-x-12 border-t border-border sm:columns-2 lg:columns-3">
                {ts.map((t) => (
                  <li key={t.s} className="break-inside-avoid border-b border-border">
                    <Link to={topicPath(t.s)} className="group block py-2.5 leading-snug">
                      <span className="block font-semibold group-hover:text-primary">{t.n}</span>
                      {!subject && <span className="block text-xs text-muted-foreground">{t.c}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
