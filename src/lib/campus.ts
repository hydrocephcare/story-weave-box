// Years, semesters, units, timetables and lecturers belong to one university's course plan. A reader sees them only when they are signed in
// and registered at a university whose plan we hold. Everyone else, anywhere in the world, sees the same material arranged by subject.
import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { inApp } from "@/lib/phoneApp";
import { isGuest } from "@/lib/signedInFlag";
import { isMku } from "@/lib/university";
import { worldBody, worldTitle } from "@/lib/worldText.js";

export type Mine = { year: number | null; university: string | null };
const FLAG = "ompath_campus_plan";
const listeners = new Set<() => void>();
const read = (): boolean => { if (inApp) return true; try { return !isGuest() && localStorage.getItem(FLAG) === "1"; } catch { return false; } };
let plan = read();

/** The universities whose course plan the site holds. */
export const hasPlan = (university: string | null | undefined): boolean => inApp || isMku(university);
export const campusPlan = (): boolean => plan;
export function setCampusPlan(next: boolean) {
  const value = inApp || next;
  try { if (value) localStorage.setItem(FLAG, "1"); else localStorage.removeItem(FLAG); } catch { /* storage blocked */ }
  if (value === plan) return;
  plan = value;
  listeners.forEach((l) => l());
}
/** True when this reader follows a course plan we hold, so years and units mean something to them. */
export function useCampusPlan(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, campusPlan, campusPlan);
}

const known = new Map<string, Mine>();
const asking = new Map<string, Promise<Mine>>();
export const knownProfile = (userId: string): Mine | undefined => known.get(userId);
const yearIn = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 6 ? n : null; };

/** The year and university on an account, asked for once. */
export function loadProfile(userId: string): Promise<Mine> {
  const have = known.get(userId);
  if (have) return Promise.resolve(have);
  const running = asking.get(userId);
  if (running) return running;
  const job = Promise.resolve((supabase as unknown as { from: (t: string) => any }).from("profiles").select("study_year,university").eq("user_id", userId).maybeSingle())
    .then(({ data, error }: { data: { study_year?: number | string; university?: string } | null; error?: unknown }) => {
      const mine = { year: yearIn(data?.study_year), university: data?.university ?? null };
      if (!error) { known.set(userId, mine); setCampusPlan(hasPlan(mine.university)); }
      return mine;
    })
    .catch(() => ({ year: null, university: null }))
    .finally(() => asking.delete(userId));
  asking.set(userId, job);
  return job;
}
/** Called when the profile form is saved, so the site follows the new university straight away. */
export function rememberProfile(userId: string, mine: Mine) {
  known.set(userId, mine);
  setCampusPlan(hasPlan(mine.university));
  window.dispatchEvent(new Event("ompath:year"));
}

/** Mounted once: keeps the rule right as people sign in and out. */
export function useCampusWatch(userId: string | null | undefined, loading: boolean) {
  useEffect(() => {
    if (loading) return;
    if (!userId) { setCampusPlan(false); return; }
    void loadProfile(userId);
  }, [userId, loading]);
}

/** A title, or the text of a note, as this reader should see it. */
export const forReader = (title: string, follows = plan): string => (follows ? title : worldTitle(title));
export const forReaderBody = (content: string, follows = plan): string => (follows ? content : worldBody(content));

/** "Year 4" and "Year 4: " are left out of a line of text for readers who follow no course plan of ours. */
export const withoutYear = (text: string, show = plan): string => (show ? text : text.replace(/\bYear\s*[1-6]\b(?:\s*(?:[:·,›|-]|MBChB)\s*)?/g, "").replace(/\s*[·,|:-]\s*$/, "").trim());
