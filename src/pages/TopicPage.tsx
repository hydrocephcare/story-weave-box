import { useCampusPlan } from "@/lib/campus";
import { topicIndexable, topicTitle } from "@/lib/topicMeta";
import "@/styles/topic-editorial.css";
import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from "react";
import { useReadLog } from "@/lib/readLog";
import SaveTopicButton from "@/components/SaveTopicButton";
import TopicRevisionAction from "@/components/TopicRevisionAction";
import MyNotesBox from "@/components/MyNotesBox";
import BooksForPage from "@/components/BooksForPage";
import ContactBox, { ContactLine } from "@/components/health/ContactBox";
import HealthNow from "@/components/health/HealthNow";
import SponsorLine from "@/components/SponsorLine";
import AdSlot from "@/components/AdSlot";
import StudyTools from "@/components/StudyTools";
import OwnFigure from "@/components/OwnFigure";
import { REPORT_TOPICS, reportHeadline } from "@/lib/reportTopics.js";
import { useOwnPictures } from "@/lib/pictures";
import ArticleRail, { railGrid } from "@/components/ArticleRail";
import Contents from "@/components/Contents";
import NoteComments from "@/components/NoteComments";
import { cleanTitle } from "@/components/NoteRow";
import RelatedReading, { type Related } from "@/components/RelatedReading";
import ReadingDone from "@/components/ReadingDone";
import TopicVersus from "@/components/topics/TopicVersus";
import TopicPractice, { sortWritten, topicEssays, topicMcqs, type PracticeEssay, type PracticeMcq } from "@/components/TopicPractice";
import OutlineLine from "@/components/OutlineLine";
import { Link, Navigate, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Check, ClipboardCheck, Link2, Share2, ChevronDown, ChevronRight, Info, RefreshCw, Sparkles, X, Printer, ThumbsUp, ThumbsDown } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { aiPaused, looksLikeBot } from "@/lib/topicWriter";
import { openSubscribePrompt } from "@/lib/subscribe-prompt";
import { DOMAIN_STYLE, imageCaption, rememberTopic, slugFromName, topicPath, useTopicIndex, useTopicPage, type TopicIndexItem, type TopicQuestion } from "@/lib/topics";
import { Answer } from "@/components/ai/AnswerText";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { buildBlogPath } from "@/lib/store";
import { cn } from "@/lib/utils";
import { openAI } from "@/lib/aiEvents";
import DidYouMean from "@/components/DidYouMean";
import LibrarySearchHits from "@/components/LibrarySearchHits";

const SITE = "https://www.ompathstudy.com";
const darkButton = "inline-flex items-center gap-2 rounded-lg border border-white/25 px-4 text-[15px] font-semibold text-white transition-colors hover:bg-white/10";
const anchor = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** One section of the article: a large serif heading and text that flows. No boxes, no rules, no colour bars: space and type do the work. */
const TopicStart = lazy(() => import("@/components/topics/TopicStart"));
const Latest = lazy(() => import("@/components/health/Latest"));
const TopicHealth = lazy(() => import("@/components/health/TopicHealth"));

function Section({ id, title, children, first, deep }: { id: string; title: string; children: ReactNode; first?: boolean; deep?: boolean }) {
  return (
    <section id={id} data-deep={deep ? "1" : undefined} className={cn("topic-section scroll-mt-28", first ? "pt-1" : "mt-12 sm:mt-14")}>
      <div className="topic-section-heading"><h2>{title}</h2></div>
      <div className="topic-prose flow mt-4 space-y-4 text-[16px] leading-[1.78] text-foreground/85 sm:space-y-5 sm:text-[17px] sm:leading-[1.75] [&_strong]:font-semibold [&_strong]:text-foreground">{children}</div>
    </section>
  );
}

const escRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let termCache: { key: number; re: RegExp; map: Map<string, string> } | null = null;
function termMatcher(index: TopicIndexItem[], skip: string) {
  if (termCache && termCache.key === index.length) return termCache;
  const items = index.filter((t) => t.n.length >= 5 && (t.d >= 3 || t.ai)).sort((a, b) => b.n.length - a.n.length);
  const map = new Map(items.map((t) => [t.n.toLowerCase(), t.s] as const));
  const re = new RegExp("(?<![A-Za-z0-9-])(" + items.map((t) => escRe(t.n)).join("|") + ")(?![A-Za-z0-9-])", "gi");
  termCache = { key: index.length, re, map };
  void skip;
  return termCache;
}
/** Plain text in which every subject that has its own page is tappable (it opens the quick-read panel). */
function Linked({ text, self }: { text: string; self: string }) {
  const index = useTopicIndex();
  if (!index?.length || text.length < 12) return <>{text}</>;
  const { re, map } = termMatcher(index, self);
  const out: ReactNode[] = []; const used = new Set<string>();
  let last = 0; let n = 0;
  for (const m of text.matchAll(re)) {
    const slug = map.get(m[0].toLowerCase());
    if (!slug || slug === self || used.has(slug) || n >= 2) continue;
    used.add(slug); n++;
    out.push(text.slice(last, m.index), <a key={m.index} href={`/topic/${slug}`} className="note-link topic-link">{m[0]}</a>);
    last = (m.index ?? 0) + m[0].length;
  }
  out.push(text.slice(last));
  return <>{out}</>;
}

/** Splits long prose into short paragraphs (two sentences each) so nothing reads as a wall of text. */
const chunkText = (text: string): string[] => {
  const sents = text.replace(/\s+/g, " ").trim().match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g)?.map((x) => x.trim()).filter(Boolean) ?? [text];
  if (sents.length <= 2) return [text.trim()];
  const out: string[] = []; let cur = "";
  for (const x of sents) { if (cur && (cur.split(/[.!?]\s/).length >= 2 || (cur + " " + x).length > 300)) { out.push(cur); cur = x; } else cur = cur ? cur + " " + x : x; }
  if (cur) out.push(cur);
  return out;
};
function Paras({ text, self = "" }: { text: string; self?: string }) {
  return <>{chunkText(text).map((p, i) => <p key={i}><Linked text={p} self={self} /></p>)}</>;
}

function Bullets({ items, self = "" }: { items: string[]; self?: string }) {
  return (
    <ul className="topic-bullets my-3 list-disc space-y-2.5 pl-6 marker:text-primary">
      {items.map((b, i) => (
        <li key={i} className="pl-1.5 leading-relaxed"><Linked text={b} self={self} /></li>
      ))}
    </ul>
  );
}

function TestTable({ rows }: { rows: { a: string; b: string }[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <dl>
        {rows.map((r, i) => (
          <div key={i} className="grid gap-x-8 gap-y-1 border-b border-border px-5 py-3.5 last:border-b-0 odd:bg-muted/50 sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]"><dt className="text-[1.1rem] font-bold leading-snug sm:text-[1.15rem]">{r.a}</dt><dd className="text-[1.1rem] leading-relaxed text-foreground/85 sm:text-[1.15rem]">{r.b}</dd></div>
        ))}
      </dl>
    </div>
  );
}

function Disclaimer({ disease }: { disease: boolean }) {
  return (
    <p className="flex gap-2.5 text-[14.5px] leading-relaxed text-muted-foreground" role="note">
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span><strong className="font-semibold text-foreground/80">For learning, not medical advice.</strong> {disease ? "If you think you or someone you know may have this condition, please see a doctor or health worker. In an emergency, go to the nearest hospital." : "Always check against your lecturers' notes and your textbooks."} <Link to="/get-help" className="font-bold text-primary hover:underline">Need to talk to someone?</Link></span>
    </p>
  );
}

/** A quiet placeholder until the page opens: no words about how it is made. */
/** Drill mode: the viva questions one at a time. Tap to see the answer, then mark it "Got it" or "Again"; what you mark is remembered on this device. */
function DrillMode({ slug, items, onClose }: { slug: string; items: { q: string; a: string }[]; onClose: () => void }) {
  const key = `ompath_drill_${slug}`;
  const [marks, setMarks] = useState<Record<number, "got" | "again">>(() => { try { return JSON.parse(localStorage.getItem(key) ?? "{}") as Record<number, "got" | "again">; } catch { return {}; } });
  const [pile, setPile] = useState<number[]>(() => items.map((_, i) => i));
  const [pos, setPos] = useState(0);
  const [show, setShow] = useState(false);
  const save = (next: Record<number, "got" | "again">) => { setMarks(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ } };
  const mark = (v: "got" | "again") => { save({ ...marks, [pile[pos]]: v }); setShow(false); setPos((p) => p + 1); };
  const again = items.map((_, i) => i).filter((i) => marks[i] === "again");
  const done = pos >= pile.length;
  const item = items[pile[pos]];
  return (
    <section aria-label="Drill mode" className="no-print mb-8 rounded-3xl border border-primary/30 bg-primary/5 p-5 sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold text-primary">Drill · {Math.min(pos + 1, pile.length)} of {pile.length} · {again.length} to revise</p>
        <button type="button" onClick={onClose} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted" aria-label="Close drill"><X className="h-4 w-4" /></button>
      </div>
      {!done && item ? (
        <>
          <p className="mt-4 font-serif text-2xl font-bold leading-snug sm:text-[1.7rem]">{item.q}</p>
          {show
            ? <p className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-[17px] leading-[1.7]">{item.a}</p>
            : <button type="button" onClick={() => setShow(true)} className="mt-5 rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-primary-foreground">Show answer</button>}
          {show && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => mark("got")} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/50 bg-emerald-500/10 px-5 py-2 text-sm font-bold text-emerald-700 dark:text-emerald-300"><Check className="h-4 w-4" aria-hidden /> Got it</button>
              <button type="button" onClick={() => mark("again")} className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/50 bg-amber-500/10 px-5 py-2 text-sm font-bold text-amber-700 dark:text-amber-300"><RefreshCw className="h-4 w-4" aria-hidden /> Again</button>
            </div>
          )}
        </>
      ) : (
        <div className="mt-4">
          <p className="font-serif text-2xl font-bold">{again.length ? `${again.length} to go over again` : "All of them, well done"}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {again.length > 0 && <button type="button" onClick={() => { setPile(again); setPos(0); setShow(false); }} className="rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground">Drill the {again.length} I missed</button>}
            <button type="button" onClick={() => { save({}); setPile(items.map((_, i) => i)); setPos(0); setShow(false); }} className="rounded-full border border-border bg-background px-5 py-2.5 text-sm font-bold hover:bg-muted">Start again</button>
          </div>
        </div>
      )}
    </section>
  );
}

/** "Was this page helpful?": one vote per visitor; pages students vote down are listed for the admin to rewrite. */
function HelpfulVote({ slug }: { slug: string }) {
  const key = `ompath_vote_${slug}`;
  const [voted, setVoted] = useState<number>(() => { try { return Number(localStorage.getItem(key) ?? 0); } catch { return 0; } });
  const send = (v: 1 | -1) => {
    setVoted(v);
    try {
      localStorage.setItem(key, String(v));
      let id = localStorage.getItem("ompath_vote_id");
      if (!id) { id = crypto.randomUUID(); localStorage.setItem("ompath_vote_id", id); }
      void (supabase as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> }).rpc("vote_topic", { p_slug: slug, p_visitor: id, p_vote: v });
    } catch { /* ignore */ }
  };
  const btn = (on: boolean) => cn("inline-flex h-10 w-10 items-center justify-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted");
  return (
    <div className="no-print mt-14 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-muted/30 px-5 py-4">
      <p className="font-semibold">{voted ? "Thanks, that helps us improve this page." : "Was this page helpful?"}</p>
      <div className="flex gap-2">
        <button type="button" aria-label="Yes, helpful" aria-pressed={voted === 1} onClick={() => send(1)} className={btn(voted === 1)}><ThumbsUp className="h-4 w-4" /></button>
        <button type="button" aria-label="No, not helpful" aria-pressed={voted === -1} onClick={() => send(-1)} className={btn(voted === -1)}><ThumbsDown className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

/** Under the parts that are open: the headings that follow, as quiet placeholders. Readers are never told how a page is made. */
function Coming({ headings, busy, retry }: { headings: string[]; busy: boolean; retry: () => void }) {
  if (!busy) return (
    <div className="mt-12 border-t border-border pt-6">
      <p className="text-lg font-semibold">Part of this page did not load.</p>
      <button type="button" onClick={retry} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90"><RefreshCw className="h-4 w-4" aria-hidden /> Try again</button>
    </div>
  );
  return (
    <div className="mt-12 space-y-10" role="status" aria-label="Loading">
      {headings.slice(0, 4).map((h) => (
        <div key={h}>
          <h2 className="font-serif text-[1.6rem] font-bold leading-tight text-foreground/45 sm:text-[2rem]">{h}</h2>
          <div aria-hidden className="mt-4 animate-pulse space-y-3"><div className="h-4 w-full rounded bg-foreground/10" /><div className="h-4 w-11/12 rounded bg-foreground/10" /><div className="h-4 w-4/5 rounded bg-foreground/10" /></div>
        </div>
      ))}
    </div>
  );
}

/** While the notes are on their way: the short answers the site already has, and one thin moving line instead of empty grey boxes. */
function Writing({ slug, name }: { slug: string; name: string }) {
  return <div className="space-y-7"><Suspense fallback={null}><TopicStart slug={slug} name={name} /></Suspense><div role="status" aria-label={`Loading ${name}`} className="h-1.5 overflow-hidden rounded-full bg-primary/15"><div className="topic-bar h-full w-1/3 rounded-full bg-primary" /></div></div>;
}

const Bar = ({ className }: { className: string }) => <div className={cn("rounded bg-foreground/10", className)} />;
/** The same page, before its words arrive: header, contents and paragraphs stand where they will be, so nothing jumps. */
function TopicLoading({ slug, name }: { slug: string; name: string }) {
  return (
    <main className="pb-24 lg:pb-20" aria-busy="true">
      <header className="bg-[hsl(var(--ink))] text-white">
        <div className="mx-auto max-w-6xl px-5 pb-10 pt-6 sm:pt-8 lg:pb-14">
          <nav aria-label="Breadcrumb" className="text-sm text-white/70"><Link to="/topics" className="hover:text-white hover:underline">Topics</Link></nav>
          <h1 className="mt-3 text-balance font-serif text-[2.6rem] font-bold leading-[1.04] tracking-tight [overflow-wrap:anywhere] sm:text-6xl">{name}</h1>
          <div className="mt-6 max-w-3xl animate-pulse space-y-3 motion-reduce:animate-none" aria-hidden><div className="h-5 rounded bg-white/15" /><div className="h-5 w-11/12 rounded bg-white/15" /><div className="h-5 w-3/5 rounded bg-white/15" /></div>
          <div className="mt-7 flex animate-pulse gap-2.5 motion-reduce:animate-none" aria-hidden><div className="h-11 w-36 rounded-lg bg-white/15" /><div className="h-11 w-28 rounded-lg bg-white/10" /></div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5 pt-8 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14">
        <div className="hidden animate-pulse space-y-5 pt-2 motion-reduce:animate-none lg:block" aria-hidden>{["w-4/5", "w-3/5", "w-11/12", "w-1/2", "w-3/4", "w-2/3", "w-4/5"].map((w, i) => <Bar key={i} className={cn("h-4", w)} />)}</div>
        <div className="min-w-0 space-y-10">
          <span role="status" className="sr-only">Loading {name}</span>
          <Suspense fallback={null}><TopicStart slug={slug} name={name} /></Suspense>
          {["w-1/2", "w-2/5", "w-3/5"].map((w) => <div key={w} className="animate-pulse space-y-3.5 motion-reduce:animate-none" aria-hidden><Bar className={cn("mb-5 h-8", w)} /><Bar className="h-4" /><Bar className="h-4 w-11/12" /><Bar className="h-4 w-full" /><Bar className="h-4 w-2/3" /></div>)}
        </div>
      </div>
    </main>
  );
}

/** /topic/<slug>: a plain, readable article about one subject (definition first), with the library's notes and questions underneath. */
export default function TopicPage() {
  const plan = useCampusPlan();
  const { slug = "" } = useParams();
  const [shared, setShared] = useState("");
  const { topic, page, phase, fresh, redirectTo, retry, writing, coming, name } = useTopicPage(slug);
  useReadLog(topic?.n ?? name);
  const [zoom, setZoom] = useState<number | null>(null);
  const { isAdmin } = useAuth();
  const [adminMsg, setAdminMsg] = useState("");
  const [showFresh, setShowFresh] = useState(false);
  useEffect(() => { if (!fresh) return; setShowFresh(true); const t = setTimeout(() => setShowFresh(false), 9000); return () => clearTimeout(t); }, [fresh]);
  useEffect(() => { document.body.classList.add("has-toc-bar"); return () => document.body.classList.remove("has-toc-bar"); }, []);
  useEffect(() => { if (topic || page) rememberTopic(slug, topic?.n ?? name); }, [slug, topic, page]); // eslint-disable-line react-hooks/exhaustive-deps
  const practice = useMemo<PracticeMcq[]>(() => [...topicMcqs(topic), ...(page?.mcqs ?? [])], [topic, page]);
  const written = useMemo<PracticeEssay[]>(() => [
    ...topicEssays(topic),
    ...[...(page?.essays ?? []), ...(page?.saqs ?? [])].map((q) => ({ q: q.q, a: q.answer, marks: q.marks })),
    ...(page?.exam ?? []).map((t) => { const i = t.search(/\?\s[—–]\s/); return i > 0 ? { q: t.slice(0, i + 1), a: t.slice(i + 1).replace(/^\s*[—–]\s*/, "") } : { q: "", a: "" }; }),
  ], [topic, page]);
  const sorted = useMemo(() => sortWritten(written), [written]);
  const pictures = useOwnPictures("topic", slug);
  const hero = pictures[0] ?? null;
  const subject = topic?.c ?? (page as { subject?: string } | null)?.subject ?? "";
  const style = DOMAIN_STYLE[subject] ?? DOMAIN_STYLE.Medicine;
  const isDisease = ["Pathology", "Medicine", "Psychiatry", "Paediatrics", "Obstetrics & gynaecology", "Surgery", "Pharmacology"].includes(topic?.c ?? "") || page?.kind === "disease";

  const summary = useMemo(() => {
    if (page?.summary) return page.summary;
    if (topic?.vs) { const first = topic.vs.rows[0]; return `${topic.vs.a.n}: ${first.a[0].replace(/[.]$/, "")}. ${topic.vs.b.n}: ${first.b[0].replace(/[.]$/, "")}.`; }
    const own = topic?.sec?.[0]?.b?.[0];
    if (own && own.length >= 60) return own;
    const line = topic?.lead?.t ?? "";
    return line.length >= 60 && !/[:?]\s*$/.test(line) ? line : "";
  }, [page, topic]);

  const related = useMemo(() => {
    const seen = new Set<string>(); const out: { s: string; n: string }[] = [];
    for (const r of [...(topic?.rel ?? []), ...(page?.related ?? []).map((n) => ({ s: slugFromName(n), n }))]) { if (r.s && r.s !== slug && !seen.has(r.s)) { seen.add(r.s); out.push(r); } }
    return out.slice(0, 14);
  }, [topic, page, slug]);

  const jsonLd = useMemo(() => {
    if (!topic && !page) return null;
    const url = `${SITE}${topicPath(slug)}`;
    const faq = [...(page?.faq ?? []).map((f) => ({ q: f.q, a: f.a })), ...(topic?.qs ?? []).filter((q) => q.e).slice(0, 3).map((q) => ({ q: q.q, a: `${q.o[q.a]}. ${q.e}` }))].slice(0, 6);
    return [
      { "@context": "https://schema.org", "@type": "MedicalWebPage", name: topicTitle(name, topic?.c).replace(" | Ompath Study", ""), url, about: { "@type": "MedicalEntity", name }, description: summary || undefined, isPartOf: { "@type": "WebSite", name: "Ompath Study", url: SITE }, audience: { "@type": "Audience", audienceType: "Medical students" } },
      { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: SITE }, { "@type": "ListItem", position: 2, name: "Topics", item: `${SITE}/topics` }, { "@type": "ListItem", position: 3, name, item: url }] },
      ...(faq.length ? [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }] : []),
    ];
  }, [topic, page, slug, name, summary]);

  if (redirectTo) return <Navigate to={redirectTo.startsWith("/") ? redirectTo : topicPath(redirectTo)} replace />;

  if (phase === "loading") return <TopicLoading slug={slug} name={name} />;

  if (!topic && !page) {
    const useful = phase !== "limit" && phase !== "rejected";
    return (
      <main className={cn("mx-auto px-5 py-10 lg:py-14", useful ? "max-w-5xl" : "max-w-xl")}>
        <Helmet><title>{name} | Ompath Study</title><meta name="robots" content="noindex" /></Helmet>
        {useful && (
          <div className="space-y-7">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="font-serif text-3xl font-bold leading-tight sm:text-5xl">{name}</h1>
              <div className="flex flex-wrap gap-2.5">
                {phase !== "writing" && <button type="button" onClick={retry} className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 font-bold text-primary-foreground"><RefreshCw className="h-4 w-4" aria-hidden /> Try again</button>}
                <button type="button" onClick={() => openAI(`Give me a quick, clinically accurate overview of ${name} for a health student. Explain the definition, mechanism, key clinical features, initial investigations and first-line management in concise steps.`)} className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-5 py-2.5 font-bold hover:bg-primary/15"><Sparkles className="h-4 w-4 text-primary" aria-hidden /> Ask about it</button>
              </div>
            </div>
            {phase === "writing" ? <Writing slug={slug} name={name} /> : <Suspense fallback={null}><TopicStart slug={slug} name={name} /></Suspense>}
            <LibrarySearchHits query={name} />
            <NotesAbout name={name} />
            <DidYouMean query={name} className="text-left" />
          </div>
        )}
        {phase === "limit" && (
          <div className="text-center">
            <h1 className="font-serif text-2xl font-bold">That is today's new topics</h1>
            <p className="mt-2 text-sm text-muted-foreground">You can open more new topics tomorrow, or see the plans to open them now. Everything already on the site stays open.</p>
            <button type="button" onClick={() => openSubscribePrompt("Open as many topics as you like.")} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">View plans</button>
          </div>
        )}
        {phase === "rejected" && <div className="text-center"><h1 className="font-serif text-2xl font-bold">“{name}” is not on Ompath Study</h1><p className="mt-2 text-sm text-muted-foreground">We only cover medicine and health: diseases, anatomy, physiology, pathology, microbiology, pharmacology, and reproductive and public health.</p><DidYouMean query={name} className="mt-6 text-left" /><button type="button" onClick={retry} className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-primary px-4 py-2 text-sm font-bold text-primary hover:bg-primary/5">This is a medical term? Try again</button></div>}
        <p className="mt-6 flex justify-center gap-2"><Link to={`/search?q=${encodeURIComponent(name)}`} className="rounded-lg border border-border px-4 py-2 text-sm font-bold">Search for “{name}”</Link><Link to="/topics" className="rounded-lg border border-border px-4 py-2 text-sm font-bold">All topics</Link></p>
      </main>
    );
  }

  const aiSections = page?.sections ?? [];
  const parts = aiSections.length;
  // the other pictures are spread through the article: after the first section, then further down
  const figureAfter = (i: number) => { const rest = pictures.slice(1); const step = Math.max(1, Math.floor(parts / Math.max(1, rest.length))); return i % step === 0 ? rest[i / step] : undefined; };
  const manage = aiSections.find((s) => /manage|treat/i.test(s.h));
  const seekAfter = aiSections.length ? Math.max(0, manage ? aiSections.indexOf(manage) : aiSections.length - 1) : -1;
  const reading: Related[] = [
    ...(topic?.src ?? []).map((x) => ({ to: x.u, title: cleanTitle(x.t), detail: [plan && x.y ? `Year ${x.y}` : "", x.n].filter(Boolean).join(" · "), kind: "article" as const })),
    ...related.slice(0, 8).map((r) => ({ to: topicPath(r.s), title: r.n, detail: "Topic page", kind: "topic" as const, id: r.s })),
  ];
  const toc = [
    ...aiSections.map((s) => ({ id: anchor(s.h), t: s.h })),
    ...(!aiSections.length && topic?.vs ? [{ id: "compare", t: "Side by side" }] : []),
    ...(topic?.sec?.length ? [{ id: "notes-say", t: "In our notes" }] : []),
    ...(practice.length ? [{ id: "mcqs", t: "MCQs" }] : []),
    ...(sorted.essays.length ? [{ id: "essays", t: "Essay questions" }] : []),
    ...(sorted.shorts.length ? [{ id: "short-answers", t: "Short-answer questions" }] : []),
    ...(page?.faq?.length ? [{ id: "faq", t: "Common questions" }] : []),
    ...(reading.length ? [{ id: "related", t: "Read next" }] : []),
  ];
  const title = topicTitle(name, topic?.c);
  // a page that has no written overview yet, or a phrase that is not a subject, is kept out of search results until it has real content
  const indexable = topicIndexable(name, { ...topic, ai: page ?? topic?.ai });
  const desc = (summary || `Everything on ${name} from Ompath Study: notes, images, practice questions and related topics.`).slice(0, 155);
  const aka = [...new Set([...(topic?.a ?? []), ...(page?.aka ?? [])])].slice(0, 6);
  const firstNote = topic?.src[0];
  // subjects the public reads about too are laid out like a news report: a full headline, a wide picture, the key points, then a wider column of larger text
  const report = REPORT_TOPICS.has(slug) && aiSections.length > 4;
  const minutes = Math.max(2, Math.round([summary, ...aiSections.flatMap((s) => [s.p, ...(s.b ?? []), ...(s.t ?? []).flatMap((r) => Object.values(r))])].join(" ").split(/\s+/).length / 200));
  const actionButton = report ? "inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 text-[15px] font-semibold transition-colors hover:border-primary/60 hover:bg-primary/5" : darkButton;

  return (
    <main className="pb-24 lg:pb-20">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={desc} />
        <link rel="canonical" href={`${SITE}${topicPath(slug)}`} />
        {!indexable && <meta name="robots" content="noindex,follow" />}
        <meta property="og:title" content={title} />
        <meta property="og:description" content={desc} />
        {hero && <meta property="og:image" content={hero.url(960)} />}
        {jsonLd && <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>}
      </Helmet>

      <header className={report ? "" : "bg-[hsl(var(--ink))] text-white"}>
        {/* one set of parts, two arrangements */}
        <div className={report ? "mx-auto max-w-6xl px-5 pt-7 sm:pt-10" : cn("mx-auto grid max-w-6xl items-center gap-x-14 gap-y-8 px-5 pb-10 pt-6 sm:pt-8 lg:pb-14", hero && "lg:grid-cols-[minmax(0,1fr)_26rem]")}>
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className={cn("flex flex-wrap items-center gap-1", report ? "text-base text-muted-foreground" : "text-sm text-white/70")}><Link to="/topics" className={report ? "hover:text-primary" : "hover:text-white hover:underline"}>Topics</Link><ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden /><Link to={subject ? `/topics?subject=${encodeURIComponent(subject)}` : "/topics"} className={report ? "font-bold text-primary hover:underline" : "hover:text-white hover:underline"}>{style.label}</Link></nav>
            <h1 className={cn("mt-3 text-balance font-serif font-bold [overflow-wrap:anywhere]", report ? "max-w-4xl text-[2rem] leading-[1.14] sm:text-[2.9rem]" : "text-[2.6rem] leading-[1.04] tracking-tight sm:text-6xl")}>{report ? reportHeadline(name, aiSections.map((s) => s.h)) : name}</h1>
            {aka.length > 0 && !report && <p className="mt-3 text-base text-white/70">Also called {aka.slice(0, 3).join(", ")}</p>}
            {summary ? <p className={report ? "mt-4 max-w-3xl text-[1.15rem] leading-relaxed text-foreground/80 sm:text-[1.3rem]" : cn("mt-5 text-[1.15rem] leading-relaxed text-white/90 sm:text-xl sm:leading-relaxed", hero ? "max-w-2xl" : "max-w-3xl")}>{summary}</p> : writing ? <div className="mt-5 max-w-2xl space-y-3" aria-hidden><div className="h-5 w-full animate-pulse rounded bg-white/10" /><div className="h-5 w-2/3 animate-pulse rounded bg-white/10" /></div> : null}
            {report && <p className="mt-5 text-base text-muted-foreground"><strong className="text-foreground">OmpathStudy topics</strong><span aria-hidden> · </span>{minutes} min read{aka.length > 0 && <><span aria-hidden> · </span>Also called {aka.slice(0, 2).join(", ")}</>}</p>}
            <div className={cn("flex flex-wrap items-center gap-2.5 [&_button]:min-h-11 [&_a]:min-h-11", report ? "mt-4 pb-6" : "mt-6")}>
              {practice.length > 0 && <a href="#mcqs" className="inline-flex items-center gap-2 rounded-lg bg-[hsl(var(--highlight))] px-5 text-[15px] font-bold text-slate-950 hover:brightness-105"><ClipboardCheck className="h-4 w-4" aria-hidden /> Test yourself</a>}
              <button type="button" onClick={() => openAI(`Explain ${name} simply, then give me the five points an examiner expects.`)} className={actionButton}><Sparkles className="h-4 w-4" aria-hidden /> Ask Ompath AI</button>
              <button type="button" onClick={async () => {
                const url = `${SITE}${topicPath(slug)}`;
                try { if (navigator.share) { await navigator.share({ title: `${name} | Ompath Study`, url }); return; } } catch { return; }
                try { await navigator.clipboard.writeText(url); setShared("Link copied"); } catch { setShared(url); }
                setTimeout(() => setShared(""), 2500);
              }} className={actionButton}>{shared ? <Link2 className="h-4 w-4" aria-hidden /> : <Share2 className="h-4 w-4" aria-hidden />}{shared || "Share"}</button>
              <span className={report ? "[&_button]:rounded-lg" : "[&_button]:border-white/25 [&_button]:bg-transparent [&_button]:text-white [&_button]:rounded-lg"}><SaveTopicButton slug={slug} name={name} /></span>
            </div>
          </div>
          {hero && <OwnFigure picture={hero} title={name} hero={!report} wide={report} />}
        </div>
      </header>

      {(page?.glance?.length ?? 0) > 2 && !report && (
        <section aria-label="At a glance" className="border-b border-border bg-muted/50">
          <dl className="mx-auto grid max-w-6xl px-5 sm:grid-cols-2 lg:grid-cols-4">
            {page!.glance!.slice(0, 4).map((g) => (
              <div key={g.a} className="border-b border-border py-5 last:border-b-0 sm:pr-6 lg:border-b-0 lg:border-l lg:pl-6 lg:first:border-l-0 lg:first:pl-0"><dt className="text-base font-bold text-primary">{g.a}</dt><dd className="mt-1 text-lg font-semibold leading-snug">{g.b}</dd></div>
            ))}
          </dl>
        </section>
      )}

      <div className={cn("topic-layout mx-auto max-w-6xl px-5 pt-6 sm:pt-8", report ? "topic-report lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-14 [&>aside]:lg:order-last" : railGrid)}>
        <ArticleRail items={toc} next={reading} here={name} about={{ title: name, course: subject }} />
        <div className="topic-article min-w-0">
          {isAdmin && page && (
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-primary/50 bg-primary/5 px-3 py-2 text-xs font-semibold">
              <span className="text-primary">Admin</span>
              <button type="button" className="rounded-lg border border-border bg-background px-3 py-1.5 hover:border-primary/60" onClick={async () => { const r = await (supabase as unknown as { from: (t: string) => any }).from("topic_pages").update({ reviewed: !page.reviewed }).eq("slug", slug); setAdminMsg(r.error ? r.error.message : page.reviewed ? "Marked as not reviewed" : "Marked as reviewed"); }}>{page.reviewed ? "Mark not reviewed" : "Mark reviewed"}</button>
              <button type="button" className="rounded-lg border border-border bg-background px-3 py-1.5 hover:border-primary/60" onClick={async () => { if (!window.confirm("Remove this page? It will be written again the next time someone opens it.")) return; const r = await (supabase as unknown as { from: (t: string) => any }).from("topic_pages").delete().eq("slug", slug); setAdminMsg(r.error ? r.error.message : "Removed. It will be rewritten on the next visit."); }}>Remove and rewrite</button>
              {adminMsg && <span className="text-muted-foreground">{adminMsg}</span>}
            </div>
          )}

          {report && (page?.glance?.length ?? 0) > 0 && (
            <section aria-label="Key points" className="mb-8 rounded-xl bg-[hsl(var(--ink))] px-5 py-5 text-white sm:px-7 sm:py-6">
              <h2 className="font-serif text-xl font-bold">Key points</h2>
              <ul className="mt-3 space-y-2.5">{page!.glance!.map((g) => <li key={g.a} className="flex gap-3 text-[1.0625rem] leading-relaxed"><span className="mt-[0.7rem] h-2 w-2 shrink-0 rounded-full bg-[hsl(var(--highlight))]" aria-hidden /><span><strong>{g.a}:</strong> {g.b}</span></li>)}</ul>
            </section>
          )}
          {isDisease && <HealthNow names={[name]} className="mb-6" />}
          {plan && <OutlineLine title={name} className="mb-5" />}
          {(summary || aiSections.length > 0) && <StudyTools className="mb-6" title={name} path={topicPath(slug)} category={subject} pictures={subject === "Anatomy" || /anatom|embryo|histolog/i.test(subject)} text={[name, summary, ...aiSections.map((x) => [x.h, x.p, ...(x.b ?? [])].filter(Boolean).join("\n"))].filter(Boolean).join("\n")} />}
          <Contents items={toc} className="mb-10" />
          <div className="topic-content-start space-y-4">
            {writing && !coming && <Writing slug={slug} name={name} />}
            {!page && topic?.vs && <TopicVersus vs={topic.vs} />}
            {!writing && !page && !topic?.vs && <Suspense fallback={null}><TopicStart slug={slug} name={name} /></Suspense>}
            {!writing && !page && !topic?.vs && !topic?.sec?.length && <><NotesAbout name={name} /><LibrarySearchHits query={name} /></>}
            {coming && <p role="note" className="border-b border-border pb-4 text-base text-muted-foreground">Check doses and treatment with your textbook or national guideline before you use them.</p>}
            {!writing && !page && phase !== "rejected" && !aiPaused() && !looksLikeBot() && !topic?.sec?.length && !topic?.vs && (
              <div className="py-6">
                <p className="font-serif text-2xl font-bold">Open the full notes</p>
                <p className="mt-1 text-[16px] text-muted-foreground">Everything on {name}, from the basics to treatment.</p>
                <button type="button" onClick={retry} className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground"><RefreshCw className="h-4 w-4" aria-hidden /> Open</button>
              </div>
            )}
          </div>

          <div className={"mt-2"}>
            {page && (
              <div className="no-print mb-6 flex justify-end"><button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-primary"><Printer className="h-4 w-4" aria-hidden /> Print or save as PDF</button></div>
            )}
            {page?.unchecked && <p role="note" className="mb-8 border-l-[3px] border-amber-500 pl-4 text-[17px] leading-relaxed text-foreground/85">Check doses and treatment with your textbook or national guideline before you use them.</p>}

            {aiSections.map((s, i) => (
              <div key={`${s.h}-${i}`} data-teaches>
                <Section id={anchor(s.h)} title={s.h} first={i === 0}>
                  {s.p && <Paras text={s.p} self={slug} />}
                  {s.t && s.t.length > 0 && <TestTable rows={s.t} />}
                  {s.b && s.b.length > 0 && <Bullets items={s.b} self={slug} />}
                </Section>
                {figureAfter(i) && <OwnFigure picture={figureAfter(i)!} title={`${name}: ${s.h}`} className="mt-8" />}
                {i === Math.floor((aiSections.length - 1) / 2) && <><div className="mt-12"><Disclaimer disease={isDisease} /></div>{aiSections.length > 3 && <ContactLine about={name} />}</>}
                {/* the warning signs come right after the treatment, where a worried reader needs them */}
                {i === seekAfter && page?.whenToSeekHelp && page.whenToSeekHelp.length > 0 && (
                  <section id="seek-help" className="mt-14 scroll-mt-28 sm:mt-20">
                    <h2 className="font-serif text-[1.85rem] font-bold leading-[1.15] tracking-tight text-amber-700 dark:text-amber-400 sm:text-[2.35rem]">When to seek help</h2>
                    <p className="mt-3 text-[17px] text-foreground/85">See a doctor or health worker, or go to the nearest hospital, if there is:</p>
                    <div className="mt-4 text-[17px] leading-relaxed"><Bullets items={page.whenToSeekHelp} /></div>
                  </section>
                )}
              </div>
            ))}

            {coming && <Coming headings={coming} busy={writing} retry={retry} />}
            {topic?.rx && !aiSections.length && (
              <Section id="treatment" title="Treatment at a glance">
                <Bullets items={topic.rx.first} />
                <Link to="/pharmacology?tab=conditions" className="inline-flex items-center gap-1 text-base font-bold text-primary hover:underline">Open the pharmacology guide <ChevronRight className="h-4 w-4" /></Link>
              </Section>
            )}

            {!aiSections.length && <div className="mb-2"><Disclaimer disease={isDisease} /></div>}

            {topic && !topic.sec.length && !aiSections.length && topic.snip.length > 0 && (
              <Section id="notes-say" title="From the Ompath Study notes">
                <ul className="space-y-3">
                  {topic.snip.slice(0, 6).map((x) => (
                    <li key={x.t} className="text-[16.5px] leading-relaxed">{x.t}<Link to={x.u} className="mt-2 block text-sm font-bold text-primary hover:underline">Read this in {x.s} →</Link></li>
                  ))}
                </ul>
              </Section>
            )}

            {topic?.sec && topic.sec.length > 0 && (
              <Section id="notes-say" title="In the Ompath Study notes">
                {topic.sec.map((x) => (
                  <div key={x.u}>
                    <h3 className="font-serif text-xl font-bold">{x.h}</h3>
                    <div className="mt-3 text-[16px] leading-relaxed"><Bullets items={x.b} /></div>
                    <Link to={x.u} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">Read this in {x.s} <ChevronRight className="h-3.5 w-3.5" /></Link>
                  </div>
                ))}
              </Section>
            )}

            <TopicPractice name={name} mcqs={practice} essays={written} className="mt-16 sm:mt-20" />

            {topic && topic.imgs.length > 0 && (
              <Section id="exam-images" title="Images from past papers">
                <ul className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                  {topic.imgs.map((im, i) => (
                    <li key={im.u} className="w-[74%] shrink-0 snap-start sm:w-60"><button type="button" onClick={() => setZoom(i)} className="group block w-full overflow-hidden rounded-2xl border border-border bg-background text-left">
                      <img src={im.u} alt={imageCaption(im.a)} loading="lazy" decoding="async" className="aspect-square w-full object-cover transition duration-300 group-hover:scale-105" />
                      <span className="line-clamp-2 block p-2.5 text-xs font-medium leading-snug text-muted-foreground">{imageCaption(im.a)}</span>
                    </button></li>
                  ))}
                </ul>
                <Dialog open={zoom !== null} onOpenChange={(o) => !o && setZoom(null)}>
                  <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
                    <DialogTitle className="text-base">{zoom !== null ? imageCaption(topic.imgs[zoom].a) : ""}</DialogTitle>
                    <DialogDescription className="sr-only">Enlarged image</DialogDescription>
                    {zoom !== null && <><img src={topic.imgs[zoom].u} alt={imageCaption(topic.imgs[zoom].a)} className="mx-auto max-h-[70dvh] w-auto rounded-lg" /><Link to={topic.imgs[zoom].p} className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">Open in {topic.imgs[zoom].s} <ChevronRight className="h-4 w-4" /></Link></>}
                  </DialogContent>
                </Dialog>
              </Section>
            )}

            {page?.faq && page.faq.length > 0 && (
              <Section id="faq" title="Common questions">
                <div className="space-y-5">
                  {page.faq.map((f) => (
                    <details key={f.q} className="group"><summary className="flex cursor-pointer list-none items-start justify-between gap-3 text-[18px] font-semibold"><span>{f.q}</span><ChevronDown className="mt-1.5 h-4 w-4 shrink-0 transition group-open:rotate-180" aria-hidden /></summary><p className="mt-3 text-[17px] text-foreground/85">{f.a}</p></details>
                  ))}
                </div>
              </Section>
            )}

            <Suspense fallback={null}><Latest names={[name, ...aka]} about={name} className="mt-16 sm:mt-20" heading="font-serif text-[1.7rem] font-bold leading-tight sm:text-[2.1rem]" /></Suspense>
            <Suspense fallback={null}><TopicHealth slug={slug} name={name} className="mt-14" /></Suspense>
            <RelatedReading items={reading} here={name} about={{ title: name, course: subject }} className="mt-16 sm:mt-20" />
            <ReadingDone title={name} course={subject} selector=".topic-article [data-teaches]" linked={reading} questions={practice.length} enabled={Boolean(page) && !coming} />
            {page && <HelpfulVote slug={slug} />}
            <NoteComments slug={`topic-${slug}`} title={name} />
            {page && <MyNotesBox title={name} />}

            <div className="mt-14 sm:mt-20">
              <p className="flex items-center gap-2 font-serif text-[1.6rem] font-bold sm:text-[2rem]"><Sparkles className="h-5 w-5 text-primary" aria-hidden /> Study {name} with Ompath AI</p>
              <p className="mt-1.5 text-[15px] text-muted-foreground">Ask anything, or start with one of these. Answers use the site's notes first.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {[
                  ["Explain it simply", `Explain ${name} simply, as if I am a first-year student.`],
                  ["Quiz me", `Ask me 5 exam-style MCQs on ${name}, one at a time, and mark my answers.`],
                  ["Exam questions", `What are the most likely exam questions on ${name}, with model answers?`],
                  ["Ward round", `I am presenting a patient with ${name} on a ward round. How do I present and what will the consultant ask me?`],
                ].map(([label, q]) => <button key={label} type="button" onClick={() => openAI(q)} className="rounded-full border border-border bg-background px-4 py-2.5 text-base font-bold transition hover:border-primary/60 hover:bg-primary/5 active:scale-[.97]">{label}</button>)}
                <Link to={`/revision-pack?topic=${encodeURIComponent(name)}`} className="rounded-full border border-border bg-background px-4 py-2.5 text-base font-bold transition hover:border-primary/60 hover:bg-primary/5">Make a revision pack</Link>
              </div>
            </div>

            <ContactBox about={name} className="mt-14 sm:mt-20" />
            <BooksForPage text={`${name} ${summary}`} className="mt-14 sm:mt-20" />
            <AdSlot />
            <footer className="mt-14 pt-2 text-sm leading-relaxed text-muted-foreground">
              <SponsorLine className="mb-3" />
              <p className="font-bold text-foreground">Sources</p>
              <p className="mt-1.5">Ompath Study notes{topic ? ` (${topic.docs} ${topic.docs === 1 ? "page" : "pages"} mention ${name})` : ""} and standard medical references. Every picture is credited beside it. Found a mistake? <a className="font-bold text-primary hover:underline" href={`mailto:ompathstudy@gmail.com?subject=${encodeURIComponent(`Correction: ${name}`)}`}>Tell us</a>. <Link to="/topics" className="font-bold text-primary hover:underline">Browse all topics</Link>.</p>
            </footer>
          </div>
        </div>
      </div>

      {toc.length > 1 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur lg:hidden print:hidden">
          <div className="flex gap-1 overflow-x-auto px-3 py-2 text-sm font-semibold" role="navigation" aria-label="On this page">
            {toc.map((t) => <a key={t.id} href={`#${t.id}`} className="shrink-0 rounded-full bg-muted px-3.5 py-1.5 text-muted-foreground hover:text-foreground">{t.t}</a>)}
          </div>
        </div>
      )}
    </main>
  );
}

/** While a topic page cannot be built, the notes on this site that are about the same thing, so the reader is never left with an error alone. */
function NotesAbout({ name }: { name: string }) {
  const [rows, setRows] = useState<{ id: string; title: string; slug: string | null; category: string }[] | null>(null);
  const [selected, setSelected] = useState<{ id: string; title: string; slug: string | null; category: string } | null>(null);
  useEffect(() => {
    let on = true;
    const words = name.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 3).slice(0, 3);
    if (!words.length) { setRows([]); return; }
    const filter = words.map((w) => `title.ilike.%${w}%`).join(",");
    void Promise.resolve((supabase as any).from("articles").select("id,title,slug,category").eq("published", true).is("deleted_at", null).eq("password_protected", false).or("scheduled_at.is.null,scheduled_at.lte." + new Date().toISOString()).or(filter).limit(40)).then(({ data }: { data: { id: string; title: string; slug: string | null; category: string }[] | null }) => {
      if (!on) return;
      const score = (t: string) => words.filter((w) => t.toLowerCase().includes(w)).length;
      setRows((data ?? []).filter((r) => !/mcq|question|exam|paper|quiz|bank/i.test(r.title)).sort((a, b) => score(b.title) - score(a.title)).slice(0, 8));
    }, () => { if (on) setRows([]); });
    return () => { on = false; };
  }, [name]);
  if (!rows || rows.length === 0) return null;
  return (
    <section className="mt-8" aria-label={`Notes about ${name}`}>
      <h2 className="font-serif text-lg font-bold">Notes on this site about “{name}”</h2>
      <ul className="mt-1 divide-y divide-border border-y border-border text-left">
        {rows.map((r) => <li key={r.id}><button type="button" onClick={() => setSelected(r)} className="block w-full py-2.5 text-left text-[15px] font-semibold text-foreground hover:text-primary">{r.title}<span className="block text-xs font-normal text-muted-foreground">{r.category}</span></button></li>)}
      </ul>
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="flex h-[88dvh] max-h-[88dvh] flex-col overflow-hidden sm:max-w-5xl">
          <DialogTitle className="pr-7 text-base">{selected?.title ?? "Study note"}</DialogTitle>
          <DialogDescription className="text-xs">{selected?.category ?? "Published OmpathStudy resource"}</DialogDescription>
          {selected && <iframe title={selected.title} src={buildBlogPath(selected)} className="min-h-0 flex-1 rounded-lg border border-border bg-background" />}
        </DialogContent>
      </Dialog>
    </section>
  );
}
