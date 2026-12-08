import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";

const EVENT = "ompath:current-unit";
const keyFor = (userId?: string | null) => userId ? `ompath_current_unit:user:${userId}` : "ompath_current_unit:guest";
const read = (userId?: string | null) => {
  try { return localStorage.getItem(keyFor(userId)) || ""; } catch { return ""; }
};

/** Remember the learner's current academic unit across the MCQ and resource libraries. */
export function useCurrentUnit(): [string, (unit: string | null) => void] {
  const { user } = useAuth();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision((n) => n + 1);
    window.addEventListener(EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  void revision;
  const setUnit = (value: string | null) => {
    try {
      if (value?.trim()) localStorage.setItem(keyFor(user?.id), value.trim());
      else localStorage.removeItem(keyFor(user?.id));
    } catch { /* storage blocked */ }
    window.dispatchEvent(new Event(EVENT));
  };
  return [read(user?.id), setUnit];
}
