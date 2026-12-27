import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CheckCheck, ChevronDown, Download, Eye, FileText, FolderOpen, Flag, Printer, Target } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useMyYear } from "@/hooks/useMyYear";
import { useOutlineProgress } from "@/hooks/useOutlineProgress";
import { COURSE_OUTLINES, type CourseOutline, type OutlineSection } from "@/data/courseOutlines";
import DriveFileViewer, { type DriveFile } from "@/components/DriveFileViewer";
import { startDownload } from "@/lib/driveDownload";
import { updateMetaTags, SITE_URL } from "@/lib/seo";
import registry from "@/data/libraries.json";
import { outlineMeta } from "@/lib/libraryMeta";
import ShareButton from "@/components/ShareButton";
import { findOutline, libraryFileNames, loadYearOutlines, OUTLINE_YEARS } from "@/lib/outlineEngine";
import { toggleFlag, useTopicFlags } from "@/lib/topicFlags";
import { Skeleton } from "@/components/ui/skeleton";
import ConnectedLearning from "@/components/ConnectedLearning";
import { ROTATIONS } from "@/clinical/types";
import { Link2 } from "lucide-react";
import PageBand from "@/components/PageBand";
import PictureRow from "@/components/PictureRow";
import UnitPhotoTile from "@/components/UnitPhotoTile";
import { photosOnce } from "@/components/UnitTile";
import { useIsMku, neutral } from "@/lib/university";

// Turn an outline title into a library search: first clause, no roman numerals/brackets, first three real words.
const STOP = new Set(["and","the","of","in","for","to","a","an","i","ii","iii","iv","vs","thread","introduction","overview","principles","disorders","drugs","agents","used"]);
const queryWords = (title: string) =>
  title.split(/ — | – |:/)[0].replace(/\([^)]*\)/g, " ").split(/[^A-Za-z0-9-]+/).filter((w) => w.length > 2 && !STOP.has(w.toLowerCase()));

/** Best library search for a topic that actually has files: two words first, then the most specific single word. */
function findNotes(title: string, names: string[]): { q: string; n: number } | null {
  if (/^(CAT|Weeks?)(\s|$)/.test(title) || names.length === 0) return null;
  const words = queryWords(title);
  const tries = [words.slice(0, 2).join(" "), ...words.slice(0, 2).sort((a, b) => b.length - a.length)].filter(Boolean);
  for (const q of tries) {
    const parts = q.toLowerCase().split(" ");
    const n = names.reduce((k, nm) => (parts.every((p) => nm.includes(p)) ? k + 1 : k), 0);
    if (n > 0) return { q, n };
  }
  return null;
}

const pct = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0);
const countItems = (o: CourseOutline) => o.sections.reduce((n, s) => n + s.items.length, 0);

/** /course-outlines (year overview) and /course-outlines/<unit> (one tracker). */
export default function CourseOutlinesRoute() {
  const { dept } = useParams();
  const [params] = useSearchParams();
  const { year: selectedYear } = useMyYear();
  const legacy = params.get("d");
  if (!dept && legacy && COURSE_OUTLINES.some((o) => o.id === legacy)) return <Navigate to={`/course-outlines/${legacy}`} replace />;
  const yearMatch = dept?.match(/^year-([1-6])$/);
  if (!dept || yearMatch) {
    const year = yearMatch ? Number(yearMatch[1]) : selectedYear && selectedYear <= 4 ? selectedYear : 4;
    return <OutlineIndex year={year} />;
  }
  return <OutlineLoader id={dept} />;
}

function OutlineIndex({ year }: { year: number }) {
  const { user } = useAuth();
  const { done } = useOutlineProgress(user?.id ?? null);
  const [list, setList] = useState<CourseOutline[] | null>(null);

  useEffect(() => {
    let on = true; setList(null);
    loadYearOutlines(year).then((l) => { if (on) setList(l); });
    return () => { on = false; };
  }, [year]);

  useEffect(() => {
    updateMetaTags({
      title: `Year ${year} Course Outlines & Study Checklists | ${registry.brand}`,
      description: `Year ${year} MBChB course outlines and study checklists with a tick-off tracker, linked to the notes in the library. ${(registry.seoCredit ?? registry.credit)}.`,
      image: `${SITE_URL}/og/library/outline-all.jpg`, url: `${SITE_URL}/course-outlines/year-${year}`, type: "website",
    });
    window.scrollTo({ top: 0 });
  }, [year]);

  const curated = (list ?? []).filter((o) => !o.auto);
  const autos = (list ?? []).filter((o) => o.auto);
  const nav = useNavigate();
  const photos = photosOnce((list ?? []).map((o) => o.department));
  const tile = (o: CourseOutline) => {
    const total = countItems(o), d = o.sections.reduce((n, s) => n + s.items.filter((i) => done.has(i.id)).length, 0);
    return <li key={o.id}><UnitPhotoTile name={o.department} photo={photos.get(o.department)} to={`/course-outlines/${o.id}`} detail={user && d ? `${pct(d, total)}% covered` : `${total} ${o.auto ? "files" : "topics"}`} /></li>;
  };
  const tiles = "mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4";

  return (
    <div>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: `Year ${year}`, to: `/year/${year}` }, { label: "Course outlines" }]}
        title="Course outlines and checklists"
        lead="Every unit, topic by topic, with the matching notes one tap away. Tick topics as you cover them and flag the hard ones."
        tabs={OUTLINE_YEARS.map((y) => ({ value: y, label: `Year ${y}` }))} tab={year} onTab={(y) => nav(`/course-outlines/year-${y}`)}
      />
      <div className="mx-auto max-w-6xl space-y-12 px-5 py-8 sm:py-10">
        {!list && <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="aspect-[4/3] rounded-xl" />)}</div>}
        {curated.length > 0 && <section><h2 className="font-serif text-2xl font-bold">From the departments</h2><p className="mt-1 text-muted-foreground">What each department teaches, week by week.</p><ul className={tiles}>{curated.map(tile)}</ul></section>}
        {autos.length > 0 && <section><h2 className="font-serif text-2xl font-bold">{curated.length ? "Lecture checklists" : "Unit checklists"}</h2><p className="mt-1 text-muted-foreground">Made from the lecture slides in the library: open a file, read it, tick it off.</p><ul className={tiles}>{autos.map(tile)}</ul></section>}
        {year === 4 && (
          <section>
            <h2 className="font-serif text-2xl font-bold">Practise on the wards</h2>
            <ul className="mt-1 grid gap-x-10 md:grid-cols-2">
              {ROTATIONS.map((r) => <li key={r.id}><PictureRow to={`/clinical?rot=${r.id}`} title={`${r.label} cases`} detail={r.blurb} /></li>)}
            </ul>
          </section>
        )}
        {list && list.length === 0 && <p className="py-8 text-center text-muted-foreground">No outlines for Year {year} yet. <Link to="/course-outlines/year-4" className="font-semibold text-primary hover:underline">See Year 4</Link></p>}
        <p className="text-sm text-muted-foreground">{registry.credit}.</p>
      </div>
    </div>
  );
}

function OutlineLoader({ id }: { id: string }) {
  const curated = COURSE_OUTLINES.find((o) => o.id === id) ?? null;
  const [outline, setOutline] = useState<CourseOutline | null | undefined>(curated ?? undefined);
  useEffect(() => {
    let on = true;
    if (curated) { setOutline(curated); return; }
    setOutline(undefined);
    findOutline(id).then((o) => { if (on) setOutline(o); });
    return () => { on = false; };
  }, [id, curated]);
  if (outline === null) return <Navigate to="/course-outlines" replace />;
  if (!outline) return <div className="mx-auto max-w-6xl space-y-4 px-5 py-14"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-40 w-full rounded-2xl" /><Skeleton className="h-20 w-full rounded-2xl" /></div>;
  return <CourseOutlineView key={outline.id} outline={outline} />;
}

function CourseOutlineView({ outline }: { outline: CourseOutline }) {
  const mkuView = useIsMku();
  const { user, loading } = useAuth();
  const reg = registry.outlines.find((o) => o.slug === outline.id);
  const { done, toggle, setMany } = useOutlineProgress(user?.id ?? null);
  const flags = useTopicFlags();
  const flagged = useMemo(() => new Set(flags.map((f) => f.id)), [flags]);
  const [remainingOnly, setRemainingOnly] = useState(false);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [viewing, setViewing] = useState<number | null>(null);
  const [fileViewing, setFileViewing] = useState<number | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const nav = useNavigate();
  const [siblings, setSiblings] = useState<CourseOutline[]>([]);
  const signedIn = Boolean(user);

  const all = useMemo(() => outline.sections.flatMap((s) => s.items.map((i) => ({ ...i, section: s }))), [outline]);
  const doneCount = all.filter((i) => done.has(i.id)).length;
  const next = all.find((i) => !done.has(i.id));
  const docs: DriveFile[] = (outline.documents ?? []).map((d) => [d.fileId, d.name, "pdf"]);
  const topicFiles = useMemo(() => all.filter((i) => i.file).map((i) => i.file as DriveFile), [all]);
  const libraryHref = `/library/year-${outline.year}${outline.librarySlugs ? `/${outline.librarySlugs.join("/")}` : ""}`;
  const metaPath = `/course-outlines/${outline.id}`;
  const meta = reg ? outlineMeta(registry, reg) : null;
  const shareTitle = meta?.title ?? `${outline.title} | ${registry.brand}`;
  const shareText = `✅ ${outline.title} — ${all.length} ${outline.auto ? "files" : "topics"} to tick off${signedIn && doneCount ? `. I'm ${pct(doneCount, all.length)}% through` : ""}.\n${(registry.seoCredit ?? registry.credit)} · ${registry.brand}`;

  useEffect(() => {
    updateMetaTags({
      title: shareTitle,
      description: meta?.description ?? `${outline.title}: ${outline.summary} ${(registry.seoCredit ?? registry.credit)}.`,
      image: `${SITE_URL}${meta?.ogImage ?? "/og/library/outline-all.jpg"}`,
      url: `${SITE_URL}${metaPath}`,
      type: "website",
    });
    try { localStorage.setItem("ompath_last_outline", JSON.stringify({ id: outline.id, title: outline.department, year: outline.year })); } catch { /* storage blocked */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outline.id]);

  useEffect(() => { let on = true; libraryFileNames(outline.year).then((n) => { if (on) setNames(n); }); return () => { on = false; }; }, [outline.year]);
  useEffect(() => { let on = true; loadYearOutlines(outline.year).then((l) => { if (on) setSiblings(l); }); return () => { on = false; }; }, [outline.year]);

  // Open the section named in the link (#item-id) or the first one that still has work left.
  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (hash === "course-outline") window.setTimeout(() => document.getElementById("course-outline")?.scrollIntoView({ behavior: "smooth", block: "start" }), 350);
    const target = hash ? outline.sections.find((s) => s.items.some((i) => i.id === hash)) : undefined;
    const first = target ?? outline.sections.find((s) => s.items.some((i) => !done.has(i.id))) ?? outline.sections[0];
    setOpen(new Set(first ? [first.id] : []));
    if (target) window.setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "center" }), 350);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outline.id, signedIn]);

  const toggleOpen = (id: string) => setOpen((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const hardCount = all.filter((i) => flagged.has(i.id)).length;

  const link = "inline-flex items-center gap-1.5 font-semibold text-primary hover:underline";
  return (
    <div>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Course outlines", to: `/course-outlines/year-${outline.year}` }, { label: outline.department }]}
        title={`${outline.department} ${outline.auto ? "checklist" : "course outline"}`}
        lead={neutral(outline.summary, mkuView)}
        aside={
          <div className="w-full sm:w-72 print:hidden">
            {signedIn
              ? <><p className="flex justify-between text-sm"><span className="font-semibold">{doneCount} of {all.length} covered</span><span className="text-white/75">{hardCount ? `${hardCount} hard` : `${pct(doneCount, all.length)}%`}</span></p><div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[hsl(var(--highlight))]" style={{ width: `${pct(doneCount, all.length)}%` }} /></div></>
              : !loading && <p className="text-sm text-white/80"><Link to="/login" className="font-bold text-white underline underline-offset-4">Sign in</Link> to tick topics off and keep your progress.</p>}
          </div>
        }
      />

      <div className="mx-auto max-w-6xl space-y-7 px-5 py-7 sm:py-9">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[15px] print:hidden">
          {siblings.length > 1 && <select value={outline.id} onChange={(e) => nav(`/course-outlines/${e.target.value}`)} aria-label="Unit" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm sm:w-72">{siblings.map((o) => <option key={o.id} value={o.id}>{o.department}</option>)}</select>}
          <Link to={libraryHref} className={link}><FolderOpen className="h-4 w-4" aria-hidden /> Notes and files for this {outline.librarySlugs ? "unit" : "year"}</Link>
          {(outline.documents ?? []).map((d, i) => <button key={d.fileId} type="button" onClick={() => setViewing(i)} className={link}><FileText className="h-4 w-4" aria-hidden /> {d.label}</button>)}
          <button type="button" onClick={() => window.print()} className={link}><Printer className="h-4 w-4" aria-hidden /> Print</button>
          <ShareButton url={`${SITE_URL}${metaPath}`} title={shareTitle} text={shareText} />
        </div>

        {(outline.team || outline.assessment || (outline.info?.length ?? 0) > 0) && (
          <div className="border-y border-border py-4 text-[15px]">
            {outline.team && <p><b>Teachers:</b> {outline.team}</p>}
            {outline.assessment && <p className="mt-1"><b>Assessment:</b> {outline.assessment}</p>}
            {outline.info && outline.info.length > 0 && (
              <details id="course-outline" key={`info-${outline.id}-${typeof window !== "undefined" ? window.location.hash : ""}`} open={typeof window !== "undefined" && window.location.hash === "#course-outline"} className="mt-2 scroll-mt-24">
                <summary className="cursor-pointer font-semibold text-primary">Read the official outline: outcomes, topics, assessment and books</summary>
                <div className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-2">
                  {outline.info.map((block) => <section key={block.heading}><h3 className="font-bold">{neutral(block.heading, mkuView)}</h3><ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground marker:text-primary">{block.lines.map((l) => <li key={l}>{neutral(l, mkuView)}</li>)}</ul></section>)}
                </div>
              </details>
            )}
          </div>
        )}

        {signedIn && next && (
          <button
            type="button"
            onClick={() => { setOpen((cur) => new Set(cur).add(next.section.id)); window.setTimeout(() => document.getElementById(next.id)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); }}
            className="flex w-full items-center gap-4 rounded-xl bg-primary/10 px-5 py-4 text-left transition-colors hover:bg-primary/15 print:hidden"
          >
            <Target className="h-6 w-6 shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block font-bold text-foreground">Next: {next.title}</span>
              <span className="block text-sm text-muted-foreground">{next.section.title}{next.week ? ` · ${next.week}` : ""}</span>
            </span>
          </button>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <h2 className="font-serif text-2xl font-bold">{outline.auto ? "Files to cover" : "Topics"}</h2>
          <div className="flex flex-wrap gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" /> Only flagged
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={remainingOnly} onChange={(e) => setRemainingOnly(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" disabled={!signedIn} /> Only what is left
            </label>
          </div>
        </div>

        <div className="!mt-3 border-t border-border">
          {outline.sections.map((section) => (
            <SectionCard
              key={section.id}
              outline={outline}
              section={section}
              done={done}
              flagged={flagged}
              signedIn={signedIn}
              names={names}
              open={open.has(section.id)}
              remainingOnly={remainingOnly && signedIn}
              flaggedOnly={flaggedOnly}
              onOpen={() => toggleOpen(section.id)}
              onToggle={toggle}
              onMany={setMany}
              onView={(file) => setFileViewing(topicFiles.findIndex((f) => f[0] === file[0]))}
            />
          ))}
        </div>

        <p className="text-sm text-muted-foreground">
          {outline.auto ? "Built from the lecture slides in the library." : "Based on the department course outline."} Ticks are kept in this browser, so they do not follow you to another phone or computer yet.
        </p>
      </div>

      <DriveFileViewer items={docs} index={viewing} onIndexChange={setViewing} onDownload={(f) => startDownload(f[0], f[1])} where={outline.department} />
      <DriveFileViewer items={topicFiles} index={fileViewing} onIndexChange={setFileViewing} onDownload={(f) => startDownload(f[0], f[1])} where={outline.department} />
    </div>
  );
}

interface CardProps {
  outline: CourseOutline;
  section: OutlineSection;
  done: Set<string>;
  flagged: Set<string>;
  signedIn: boolean;
  names: string[];
  open: boolean;
  remainingOnly: boolean;
  flaggedOnly: boolean;
  onOpen: () => void;
  onToggle: (id: string) => void;
  onMany: (ids: string[], value: boolean) => void;
  onView: (file: DriveFile) => void;
}

function SectionCard({ outline, section, done, flagged, signedIn, names, open, remainingOnly, flaggedOnly, onOpen, onToggle, onMany, onView }: CardProps) {
  const mku = useIsMku();
  const ids = section.items.map((i) => i.id);
  const doneN = ids.filter((id) => done.has(id)).length;
  const complete = signedIn && doneN === ids.length && ids.length > 0;
  const [conn, setConn] = useState<Set<string>>(new Set());
  const items = section.items.filter((i) => (!remainingOnly || !done.has(i.id)) && (!flaggedOnly || flagged.has(i.id)));
  if ((remainingOnly || flaggedOnly) && items.length === 0) return null;

  return (
    <section className="border-b border-border">
      <button type="button" onClick={onOpen} aria-expanded={open} className="group flex w-full items-center gap-4 py-4 text-left">
        <span className="min-w-0 flex-1">
          <span className="block break-words font-serif text-lg font-bold leading-snug group-hover:text-primary">{section.title}</span>
          <span className="block text-sm text-muted-foreground">{signedIn ? `${doneN} of ${ids.length} covered` : `${ids.length} ${outline.auto ? "files" : "topics"}`}</span>
        </span>
        {complete && <CheckCheck className="h-5 w-5 shrink-0 text-primary" aria-label="All covered" />}
        <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open && (
        <div className="pb-5">
          {section.note && <p className="pb-3 text-[15px] leading-relaxed text-muted-foreground">{section.note}</p>}
          <div className="flex flex-wrap gap-x-5 gap-y-2 pb-2 text-sm font-semibold text-primary print:hidden">
            {!outline.auto && <Link to={`/revision-pack?q=${encodeURIComponent(section.title.split("·").pop()!.trim())}&unit=${encodeURIComponent(`Year ${outline.year}: ${outline.department}`)}`} className="hover:underline">Study this whole section</Link>}
            {signedIn && <><button type="button" onClick={() => onMany(ids, true)} className="hover:underline">Tick all</button><button type="button" onClick={() => onMany(ids, false)} className="hover:underline">Clear ticks</button></>}
          </div>
          <ul className="divide-y divide-border border-t border-border">
            {items.map((item) => {
              const isDone = done.has(item.id);
              const isFlagged = flagged.has(item.id);
              const hit = item.file ? null : findNotes(item.title, names);
              return (
                <li key={item.id} id={item.id} className="[content-visibility:auto] [contain-intrinsic-size:auto_64px]">
                  <div className="flex items-start gap-2 pr-2">
                    <label className={`flex min-w-0 flex-1 items-start gap-3 py-3 ${signedIn ? "cursor-pointer" : ""}`}>
                      <input
                        type="checkbox"
                        checked={isDone}
                        disabled={!signedIn}
                        onChange={() => onToggle(item.id)}
                        className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]"
                        aria-label={`Mark "${item.title}" as done`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {item.week && <span className="text-sm text-muted-foreground">{item.week}</span>}
                          <span className={`break-words text-[15px] font-semibold ${isDone ? "text-muted-foreground line-through decoration-primary/50" : "text-foreground"}`}>{item.title}</span>
                        </span>
                        {item.detail && <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">{item.detail}</span>}
                        {item.noteSlug && <Link to={`/notes/${item.noteSlug}`} onClick={(e) => e.stopPropagation()} className="mr-4 mt-1 inline-block text-sm font-semibold text-primary hover:underline">Read the notes</Link>}
                        {!outline.auto && <Link to={`/revision-pack?q=${encodeURIComponent(item.title)}&unit=${encodeURIComponent(`Year ${outline.year}: ${outline.department}`)}`} onClick={(e) => e.stopPropagation()} className="mr-4 mt-1 inline-block text-sm font-semibold text-primary hover:underline">Study this topic</Link>}
                        {item.lecturer && mku && <span className="mt-0.5 block text-sm text-muted-foreground">{item.lecturer}</span>}
                        {hit && (
                          <Link to={`/library/year-${outline.year}?q=${encodeURIComponent(hit.q)}`} onClick={(e) => e.stopPropagation()} className="mt-1 inline-block text-sm font-semibold text-primary hover:underline">{hit.n} file{hit.n === 1 ? "" : "s"} in the library</Link>
                        )}
                      </span>
                    </label>
                    <div className="flex shrink-0 items-center gap-1 pt-2.5 print:hidden">
                      {item.file && (
                        <>
                          <button type="button" onClick={() => onView(item.file as DriveFile)} aria-label={`Read ${item.title}`} className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground hover:bg-primary/90"><Eye className="h-3.5 w-3.5" /><span className="hidden sm:inline">Read</span></button>
                          <button type="button" onClick={() => startDownload(item.file![0], item.file![1])} aria-label={`Download ${item.title}`} className="rounded-full border border-primary/30 p-1.5 text-primary hover:bg-primary hover:text-primary-foreground"><Download className="h-3.5 w-3.5" /></button>
                        </>
                      )}
                      <button type="button" onClick={() => setConn((c) => { const n = new Set(c); if (n.has(item.id)) n.delete(item.id); else n.add(item.id); return n; })} aria-pressed={conn.has(item.id)} aria-label={`Show what connects to ${item.title}`} title="Connected notes, files and other disciplines" className={`rounded-full p-1.5 transition-colors ${conn.has(item.id) ? "text-primary" : "text-muted-foreground/50 hover:text-primary"}`}><Link2 className="h-4 w-4" /></button>
                      <button
                        type="button"
                        onClick={() => toggleFlag({ id: item.id, outlineId: outline.id, outlineTitle: outline.department, title: item.title })}
                        aria-pressed={isFlagged}
                        aria-label={isFlagged ? `Remove the hard flag from ${item.title}` : `Flag ${item.title} as hard`}
                        title={isFlagged ? "Flagged as hard — it will come back in Smart revision" : "Flag as hard"}
                        className={`rounded-full p-1.5 transition-colors ${isFlagged ? "text-rose-600" : "text-muted-foreground/50 hover:text-rose-600"}`}
                      ><Flag className={`h-4 w-4 ${isFlagged ? "fill-current" : ""}`} /></button>
                    </div>
                  </div>
                  {conn.has(item.id) && <div className="pb-3 print:hidden"><ConnectedLearning target={{ id: `topic:${item.id}`, title: item.title, where: `${outline.department} ${section.title}`, year: outline.year }} /></div>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
