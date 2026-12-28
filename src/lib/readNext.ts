// What to read next. Everything offered belongs with the page being read: linked to it, about the same thing, or from the same course.
// The order changes from day to day and visit to visit: what was read is left out, and what was offered before and not opened steps back.
import { useEffect, useMemo, useState } from "react";
import type { Related } from "@/components/RelatedReading";
import { useAuth } from "@/hooks/useAuth";
import { usePictures } from "@/lib/pictures";
import { allReads } from "@/lib/readLog";
import { loadTopicIndex, topicPath, type TopicIndexItem } from "@/lib/topics";

export type About = { title: string; /** the course or subject: "Medicine", or "Year 4: Internal Medicine" */ course?: string };
export type Offer = Related & { score: number };

const SUBJECTS: [RegExp, string][] = [
  [/psych/i, "Psychiatry"], [/paed|pediat/i, "Paediatrics"], [/obstet|gyn|reproduct/i, "Obstetrics & gynaecology"], [/surg|orthop|ent\b|ophthal|anaesth/i, "Surgery"], [/pharmac/i, "Pharmacology"],
  [/microbio|immunol|parasit|virol|bacteri|mycol/i, "Microbiology & immunology"], [/biochem|genetic|molecular/i, "Biochemistry & genetics"], [/physiol/i, "Physiology"],
  [/anatom|histol|embryo/i, "Anatomy"], [/pathol|haemat|hemat|oncol/i, "Pathology"], [/public|community|epidem|statist|research|nutrition/i, "Public health"], [/medicine|clinical|radiol|dermat/i, "Medicine"],
];
export const subjectOf = (course = "") => SUBJECTS.find(([rule]) => rule.test(course))?.[1] ?? "";
const COMMON = new Set("the and for with from into notes note study introduction overview management treatment diagnosis clinical disease diseases disorder disorders syndrome acute chronic medical medicine guide comprehensive definition definitions causes assessment general approach part lecture revision year".split(" "));
const stem = (w: string) => w.replace(/ies$/, "y").replace(/(?<=[^s])s$/, "");
export const wordsOf = (s: string) => new Set(s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).filter((w) => w.length > 2 && !COMMON.has(w)).map(stem));
const overlap = (a: Set<string>, b: Set<string>) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n ? n / Math.sqrt(a.size * b.size) : 0; };
/** A steady number from 0 to 1 for a text, so one visit always shows one order. */
const dice = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

export function rankNext({ about, linked, index = [], hasPicture = () => false, read = new Set(), offered = {}, seed = "", limit = 12 }: {
  about: About; linked: Related[]; index?: TopicIndexItem[]; hasPicture?: (x: Related) => boolean; read?: Set<string>; offered?: Record<string, number>; seed?: string; limit?: number;
}): Offer[] {
  const here = wordsOf(about.title), course = subjectOf(about.course), year = Number(/year\s*(\d)/i.exec(about.course ?? "")?.[1]) || 0;
  const pool = new Map<string, Offer>();
  const add = (x: Related, base: number) => {
    if (!x.title || !x.to || x.title.trim().toLowerCase() === about.title.trim().toLowerCase()) return;
    const had = pool.get(x.to);
    if (had) { had.score += 1; return; }
    pool.set(x.to, { ...x, score: base + 5 * overlap(here, wordsOf(x.title)) });
  };
  linked.forEach((x, i) => add(x, 6 - Math.min(2, i * 0.15)));
  for (const t of index) {
    // only pages that already teach something
    if (!t.ai && (t.w ?? 0) < 300) continue;
    const near = Math.max(overlap(here, wordsOf(t.n)), ...t.a.slice(0, 4).map((a) => overlap(here, wordsOf(a))));
    const sameCourse = course !== "" && t.c === course;
    if (!sameCourse && near < 0.3) continue;
    add({ to: topicPath(t.s), title: t.n, detail: t.c, kind: "topic", id: t.s }, (sameCourse ? 2 : 0) + (year && t.y.includes(year) ? 0.5 : 0) + Math.min(1.5, Math.log10(1 + t.d) / 2));
  }
  const list = [...pool.values()].map((x) => ({
    ...x,
    score: x.score + (hasPicture(x) ? 3 : 0) - (read.has(x.to) ? 9 : 0) - Math.min(4, 1.2 * (offered[x.to] ?? 0)) + 1.6 * dice(seed + x.to),
  })).sort((a, b) => b.score - a.score);
  // not five versions of one title: each pick makes near copies of itself less wanted
  const out: Offer[] = [];
  while (list.length && out.length < limit) {
    let best = 0, top = -Infinity;
    for (let i = 0; i < Math.min(list.length, 40); i++) {
      const mine = wordsOf(list[i].title);
      const s = list[i].score - 4 * Math.max(0, ...out.map((o) => overlap(mine, wordsOf(o.title)) - 0.4));
      if (s > top) { top = s; best = i; }
    }
    out.push(...list.splice(best, 1));
  }
  return out;
}

const KEY = "ompath_next_offered";
const load = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number>; } catch { return {}; } };
// one visit to a page has one list: the side column, the end of the page and the finish card all show the same order
const visits = new Map<string, { offered: Record<string, number>; seed: string; counted: boolean }>();
let visiting = "";
function visit(path: string) {
  if (visiting !== path || !visits.has(path)) {
    visiting = path;
    visits.set(path, { offered: load(), seed: `${new Date().toDateString()}${Math.floor(Math.random() * 1e6)}`, counted: false });
  }
  return visits.get(path)!;
}

/** The ranked list for the page being read. Until the topic list and pictures have loaded it is the page's own links. */
export function useReadNext(about: About | undefined, linked: Related[]): Related[] {
  const { user } = useAuth();
  const [index, setIndex] = useState<TopicIndexItem[] | null>(null);
  const article = usePictures("article"), topic = usePictures("topic"), mcq = usePictures("mcq"), essay = usePictures("essay"), flashcard = usePictures("flashcard");
  const loaded = Boolean(article && topic && mcq && essay && flashcard);
  const wanted = Boolean(about);
  useEffect(() => { if (!wanted) return; let on = true; void loadTopicIndex().then((x) => { if (on) setIndex(x); }).catch(() => { if (on) setIndex([]); }); return () => { on = false; }; }, [wanted]);
  const path = typeof window === "undefined" ? "" : window.location.pathname;
  const links = linked.map((x) => x.to).join("|");
  const list = useMemo(() => {
    if (!about || !index || !loaded) return null;
    const get = { article, topic, mcq, essay, flashcard };
    const v = visit(path);
    return rankNext({ about, linked: linked.filter((x) => x.to !== path), index, hasPicture: (x) => Boolean(get[x.kind]?.(x.id)), read: new Set([path, ...allReads(user?.id).map((r) => r.p)]), offered: v.offered, seed: v.seed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [about?.title, about?.course, index, loaded, links, path, user?.id]);
  useEffect(() => {
    if (!list?.length) return;
    const v = visit(path);
    if (v.counted) return;
    v.counted = true;
    try {
      const all = load();
      for (const x of list.slice(0, 5)) all[x.to] = Math.min(6, (all[x.to] ?? 0) + 1);
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-400))));
    } catch { /* storage blocked */ }
  }, [list, path]);
  return list ?? linked;
}
