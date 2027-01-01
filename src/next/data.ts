import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useCountry } from "@/health/country";
import { isOpen, isoDay } from "@/next/rules.js";

export type KeyDate = { label: string; date: string; act?: boolean };
export type Opportunity = { slug: string; title: string; kind: string; organiser: string; summary: string; details: { about?: string[]; get?: string[]; steps?: string[] }; place: string; country: string; online: boolean; open_to: string[]; levels: string[]; courses: string[]; topics: string[]; opens_on: string | null; closes_on: string | null; closes_time: string; starts_on: string | null; ends_on: string | null; dates: KeyDate[]; cost: string; free: boolean; apply_url: string; source_url: string; source_name: string; image: { url: string; caption?: string; credit?: string; page?: string } | null; checked_at: string; created_at: string };
export type Who = { country: string; level: string; course: string };

// ---------- the open opportunities ----------
let kept: { at: number; list: Promise<Opportunity[]> } | null = null;
const ask = async (tries = 2): Promise<Opportunity[]> => {
  try { const r = await fetch("/api/pulse", { signal: AbortSignal.timeout(12_000) }); if (!r.ok) throw new Error(String(r.status)); return ((await r.json()).list ?? []) as Opportunity[]; }
  catch (e) { if (tries <= 1) throw e; await new Promise((s) => setTimeout(s, 1200)); return ask(tries - 1); }
};
export function loadOpen(): Promise<Opportunity[]> {
  if (!kept || Date.now() - kept.at > 5 * 60_000) { const list = ask(); kept = { at: Date.now(), list }; list.catch(() => { kept = null; }); }
  return kept.list;
}
/** null while it loads. A call that closed while the tab was open is left out. */
export function useOpen(): { list: Opportunity[] | null; failed: boolean } {
  const [list, setList] = useState<Opportunity[] | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => { let on = true; loadOpen().then((l) => { if (on) setList(l.filter((o) => isOpen(o, isoDay()))); }, () => { if (on) { setList([]); setFailed(true); } }); return () => { on = false; }; }, []);
  return { list, failed };
}
/** One opportunity, open or closed. undefined while it loads, null when there is none. */
export function useOne(slug: string): Opportunity | null | undefined {
  const [one, setOne] = useState<Opportunity | null | undefined>(undefined);
  useEffect(() => {
    let on = true; setOne(undefined);
    void (async () => {
      const open = await loadOpen().catch(() => [] as Opportunity[]), found = open.find((o) => o.slug === slug);
      if (found) { if (on) setOne(found); return; }
      const r = await fetch(`/api/pulse?slug=${encodeURIComponent(slug)}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (on) setOne((r?.one as Opportunity) ?? null);
    })();
    return () => { on = false; };
  }, [slug]);
  return one;
}

// ---------- what this reader told us, kept on the device only ----------
type Me = { level: string; course: string; topics: string[]; saved: string[]; seen: string[]; stage: Record<string, string> };
const KEY = "ompath_next_v1", EVENT = "ompath:next", NOBODY: Me = { level: "", course: "", topics: [], saved: [], seen: [], stage: {} };
let me: Me | null = null;
const read = (): Me => { if (me) return me; try { me = { ...NOBODY, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { me = NOBODY; } return me!; };
export function change(part: Partial<Me>) { me = { ...read(), ...part }; try { localStorage.setItem(KEY, JSON.stringify(me)); } catch { /* kept for this visit */ } window.dispatchEvent(new Event(EVENT)); }
const subscribe = (done: () => void) => { window.addEventListener(EVENT, done); return () => window.removeEventListener(EVENT, done); };
export const useMe = (): Me => useSyncExternalStore(subscribe, read, () => NOBODY);
export function useWho(): Who { const m = useMe(), c = useCountry(); return useMemo(() => ({ country: c.id, level: m.level, course: m.course }), [c.id, m.level, m.course]); }
const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
export const toggleSaved = (slug: string) => { const { [slug]: _, ...stage } = read().stage, on = read().saved.includes(slug); change({ saved: flip(read().saved, slug).slice(-300), ...(on ? { stage } : {}) }); };
/** How far an application is. The first is what every saved one starts as. */
export const STAGES = [["", "To do"], ["started", "In progress"], ["sent", "Sent"], ["interview", "Interview"], ["accepted", "Accepted"], ["no", "Not this time"]] as const;
export function setStage(slug: string, id: string) { const m = read(), { [slug]: _, ...rest } = m.stage; change({ stage: id ? { ...rest, [slug]: id } : rest, saved: m.saved.includes(slug) ? m.saved : [...m.saved, slug].slice(-300) }); }
/** What was saved, the closed ones too. null while it loads. */
export function useSaved(): Opportunity[] | null {
  const key = useMe().saved.join(","), [list, setList] = useState<Opportunity[] | null>(null);
  useEffect(() => {
    let on = true;
    void (async () => {
      const open = await loadOpen().catch(() => [] as Opportunity[]), slugs = key.split(",").filter(Boolean);
      const all = await Promise.all(slugs.map(async (s) => open.find((o) => o.slug === s) ?? (await fetch(`/api/pulse?slug=${encodeURIComponent(s)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null))?.one));
      if (on) setList(all.filter(Boolean) as Opportunity[]);
    })();
    return () => { on = false; };
  }, [key]);
  return list;
}
export const toggleTopic = (id: string) => change({ topics: flip(read().topics, id) });
/** The address a calendar program follows: new dates arrive in it by themselves. */
export function calendarFeed(q: { who: Who; topics?: string[]; only?: string[] }) {
  const p = new URLSearchParams({ calendar: "1" });
  if (q.only) p.set("only", q.only.join(",")); else { for (const k of ["country", "level", "course"] as const) if (q.who[k]) p.set(k, q.who[k]); if (q.topics?.length) p.set("topics", q.topics.join(",")); }
  return `www.ompathstudy.com/api/pulse?${p}`;
}
