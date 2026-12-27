import { isGuest } from "@/lib/signedInFlag";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

const validYear = (value: unknown): number | null => {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1 && year <= 6 ? year : null;
};
const yearKey = (userId?: string | null) => userId ? `ompath_my_year:user:${userId}` : "ompath_my_year:guest";
const allYearsKey = (userId?: string | null) => userId ? `ompath_all_years:user:${userId}` : "ompath_all_years:guest";
const told = (userId?: string | null): number | null => {
  try { return validYear(localStorage.getItem(yearKey(userId))); } catch { return null; }
};
const readAll = (userId?: string | null): boolean => {
  try { return localStorage.getItem(allYearsKey(userId)) === "1"; } catch { return false; }
};
const profileCache = new Map<string, number | null>();

const CHOICE_EVENT = "ompath:year";
const ALL_EVENT = "ompath:all-years";

/** Save the selected year separately for each signed-in learner. Guest selection stays separate. */
export function chooseYear(year: number, userId?: string | null) {
  const safeYear = validYear(year);
  if (!safeYear) return;
  try { localStorage.setItem(yearKey(userId), String(safeYear)); } catch { /* storage blocked */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHOICE_EVENT));
}

/** The active study year: this account's last selection, otherwise its profile year. */
export function useMyYear(): { year: number | null; ready: boolean } {
  const { user, loading } = useAuth();
  const [revision, setRevision] = useState(0);
  const [profile, setProfile] = useState<{ userId: string; year: number | null } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const refresh = () => setRevision((n) => n + 1);
    window.addEventListener(CHOICE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(CHOICE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  useEffect(() => {
    if (loading) { setReady(false); return; }
    if (!user) { setProfile(null); setReady(true); return; }
    const cached = profileCache.get(user.id);
    if (cached !== undefined || profileCache.has(user.id)) {
      setProfile({ userId: user.id, year: cached ?? null });
      setReady(true);
      return;
    }

    let active = true;
    setProfile(null);
    setReady(false);
    (supabase as unknown as { from: (table: string) => any }).from("profiles")
      .select("study_year").eq("user_id", user.id).maybeSingle()
      .then(({ data }: { data: { study_year?: number | string } | null }) => {
        const year = validYear(data?.study_year);
        profileCache.set(user.id, year);
        if (active) { setProfile({ userId: user.id, year }); setReady(true); }
      })
      .catch(() => {
        profileCache.set(user.id, null);
        if (active) { setProfile({ userId: user.id, year: null }); setReady(true); }
      });
    return () => { active = false; };
  }, [user?.id, loading]);

  // Read the current account's key during render so account switching never
  // briefly displays the previous account's selected year.
  void revision;
  return { year: told(user?.id) ?? (user && profile?.userId === user.id ? profile.year : null), ready: ready || (!user && isGuest()) }; // a guest has no saved year to wait for
}

/** "All years" is also account-scoped; one learner cannot change another learner's browsing mode. */
export function useAllYears(): [boolean, (value: boolean) => void] {
  const { user } = useAuth();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision((n) => n + 1);
    window.addEventListener(ALL_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(ALL_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  void revision;
  const set = (value: boolean) => {
    try { localStorage.setItem(allYearsKey(user?.id), value ? "1" : "0"); } catch { /* storage blocked */ }
    window.dispatchEvent(new Event(ALL_EVENT));
  };
  return [readAll(user?.id), set];
}

/** The year pages should be limited to the learner's year, or null in all-years mode. */
export function useScopedYear(): { year: number | null; myYear: number | null; allYears: boolean; ready: boolean } {
  const { year, ready } = useMyYear();
  const [allYears] = useAllYears();
  return { year: allYears ? null : year, myYear: year, allYears, ready };
}

/** Extract the year from a category such as "Year 4: Internal Medicine". */
export const yearOfCategory = (category: string | null | undefined): number | null => {
  const match = String(category ?? "").match(/\byear\s*([1-6])\b/i);
  return match ? Number(match[1]) : null;
};
