// The quick-read panel: tap a highlighted word in a note and a short, scrollable summary of that topic slides in, so the reader never
// loses their place. "Open the full page" is there for those who want everything. Anything can open it with topicPeek.open(slug).
import { useEffect, useState } from "react";
import { loadStoredPage, loadTopic, type AiPage } from "@/lib/topics";
import { loadWebMedia } from "@/lib/webMedia";

export interface TopicRevisionContext {
  question?: string;
  /** Main source topic or MCQ-bank heading; the tested sub-concept remains nested beneath it. */
  parentTopic?: string;
  /** Sibling MCQs and source notes from the same topic bank, used to teach the whole parent topic. */
  parentEvidence?: string;
  testedSubtopic?: string;
  explanation?: string;
  correctAnswer?: string;
  category?: string;
  /** Complete MCQ answer choices, retained so the revision sheet teaches the tested distinction. */
  options?: string[];
  /** Unit and curriculum anchor matched from the site's own year/rotation must-knows. */
  curriculumUnit?: string;
  curriculumFact?: string;
  curriculumTopic?: string;
}
type Listener = (slug: string | null) => void;
type RevisionListener = (context: TopicRevisionContext | null) => void;
const listeners = new Set<Listener>();
const revisionListeners = new Set<RevisionListener>();
let current: string | null = null;
let revisionContext: TopicRevisionContext | null = null;
const emit = () => listeners.forEach((l) => l(current));
const emitRevision = () => revisionListeners.forEach((l) => l(revisionContext));

export const topicPeek = {
  openDrug(id: string) { current = "drug:" + id; revisionContext = null; emit(); emitRevision(); },
  open(slug: string) { current = slug.replace(/^\/?topic\//, ""); revisionContext = null; emit(); emitRevision(); },
  openRevision(slug: string, context: TopicRevisionContext = {}) { current = slug.replace(/^\/?topic\//, ""); revisionContext = context; emit(); emitRevision(); },
  isRevisionCurrent(context: TopicRevisionContext) { return current !== null && revisionContext === context; },
  close() { current = null; revisionContext = null; emit(); emitRevision(); },
  subscribe(l: Listener) { listeners.add(l); l(current); return () => { listeners.delete(l); }; },
  subscribeRevision(l: RevisionListener) { revisionListeners.add(l); l(revisionContext); return () => { revisionListeners.delete(l); }; },
};

export function useTopicPeekSlug(): string | null {
  const [slug, setSlug] = useState<string | null>(current);
  useEffect(() => topicPeek.subscribe(setSlug), []);
  return slug;
}

export function useTopicPeekRevision(): TopicRevisionContext | null {
  const [context, setContext] = useState<TopicRevisionContext | null>(revisionContext);
  useEffect(() => topicPeek.subscribeRevision(setContext), []);
  return context;
}

export interface Peek { slug: string; name: string; category: string; summary: string; points: { h: string; t: string }[]; image: { u: string; title: string } | null; names: string[]; written: boolean }

const firstSentence = (p: string) => { const m = p.match(/^.{20,260}?[.!?](\s|$)/); return (m ? m[0] : p).trim().slice(0, 260); };
const deslug = (slug: string) => slug.replace(/-/g, " ").replace(/\b([a-z])/g, (m) => m.toUpperCase());

function pointsOf(page: AiPage | null): { h: string; t: string }[] {
  if (!page) return [];
  const out: { h: string; t: string }[] = [];
  for (const s of page.sections) {
    const lead = s.p ? firstSentence(s.p) : "";
    const t = [lead, ...(s.b ?? []).slice(0, lead ? 1 : 2)].filter(Boolean).join(" ").slice(0, 380);
    if (!t) continue;
    out.push({ h: s.h.replace(/,? most likely first/i, ""), t });
    if (out.length >= 8) break;
  }
  return out;
}

/** What the panel shows at once: the summary and key points from the topic page (no waiting on the web). Never writes anything. */
export async function loadPeek(slug: string): Promise<Peek> {
  const [topic, stored] = await Promise.all([loadTopic(slug), loadStoredPage(slug)]);
  const page = stored ?? topic?.ai ?? null;
  const name = topic?.n ?? deslug(slug);
  let summary = page?.summary ?? topic?.sec?.[0]?.b?.[0] ?? "";
  let points = pointsOf(page);
  if (!points.length && topic?.sec?.length) points = topic.sec.slice(0, 3).map((s) => ({ h: s.h, t: s.b[0] ?? "" })).filter((p) => p.t);
  if (summary.length < 40) summary = "";
  return { slug, name, category: topic?.c ?? "", summary, points, image: null, names: [name, ...(topic?.a ?? []), ...(page?.aka ?? [])].slice(0, 3), written: Boolean(page) };
}

/** The picture (and, for a topic with nothing written yet, the introduction) found online; slower, so it arrives after the panel is already readable. */
export async function enrichPeek(p: Peek): Promise<Peek> {
  const media = await loadWebMedia(p.names).catch(() => null);
  if (!media) return p;
  let { summary, points } = p;
  if (!p.written && media.extract) summary = media.extract;
  if (!points.length && media.sections?.length) points = media.sections.slice(0, 6).map((x) => ({ h: x.h, t: x.p[0].slice(0, 340) }));
  if (summary.length < 40) summary = "";
  return { ...p, summary, points, image: media.hero ? { u: media.hero.u, title: media.hero.title } : p.image };
}

/** A topic with no page written yet: a short explanation of just that word, written by Ompath AI on the spot, so tapping a highlighted word always shows something real. Not saved. */
export async function aiQuickPeek(name: string): Promise<{ summary: string; points: { h: string; t: string }[] } | null> {
  const { askOmpathAi } = await import("@/lib/topicWriter");
  const ask = "Explain \"" + name + "\" to a medical student. Reply with ONLY JSON: {\"summary\":\"2 to 3 sentences: what it is and why it matters\",\"points\":[{\"h\":\"Key features\",\"t\":\"1-2 sentences\"},{\"h\":\"Diagnosis\",\"t\":\"1-2 sentences\"},{\"h\":\"Management\",\"t\":\"1-2 sentences\"}]}. Only about \"" + name + "\", nothing else.";
  try {
    const text = await askOmpathAi(ask, "", name, "");
    const j = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { summary?: string; points?: { h?: string; t?: string }[] };
    const summary = String(j.summary ?? "").trim();
    const points = (j.points ?? []).map((p) => ({ h: String(p.h ?? "").trim(), t: String(p.t ?? "").trim() })).filter((p) => p.h && p.t.length > 10).slice(0, 4);
    return summary.length > 30 ? { summary, points } : null;
  } catch { return null; }
}
