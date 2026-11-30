import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { OPEN_SEARCH_EVENT } from "@/lib/searchEvents";
import { useTrack } from "@/lib/courseTrack";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate } from "react-router-dom";

const loadPalette = () => import("@/components/SearchPalette");
const loadDentalSearch = () => import("@/components/dental/DentalSearch");
const Palette = lazy(loadPalette);
const DentalSearch = lazy(loadDentalSearch);

/**
 * Search stays out of the initial bundle, but is prefetched during idle time so
 * the first deliberate search tap does not wait for a network chunk download.
 */
export default function SearchGate() {
  const [loaded, setLoaded] = useState(false);
  const [opening, setOpening] = useState(false);
  const track = useTrack();
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  const requireAccount = useCallback(() => {
    if (loading) return false;
    if (user) return true;
    navigate("/login?redirect=%2Fsearch");
    return false;
  }, [loading, user?.id, navigate]);

  useEffect(() => {
    if (!loading && !user && loaded) setLoaded(false);
  }, [loading, user?.id, loaded]);

  useEffect(() => {
    const preload = () => {
      void (track !== "medicine" ? loadDentalSearch() : loadPalette()).catch(() => undefined);
    };
    let idleId: number | undefined;
    const onPreload = () => preload();
    window.addEventListener("ompath:preload-search", onPreload);
    let timeoutId: number | undefined;
    if ("requestIdleCallback" in window) {
      idleId = window.requestIdleCallback(preload, { timeout: 2500 });
    } else {
      timeoutId = window.setTimeout(preload, 1200);
    }
    return () => {
      if (idleId !== undefined && "cancelIdleCallback" in window) window.cancelIdleCallback(idleId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      window.removeEventListener("ompath:preload-search", onPreload);
    };
  }, [track]);

  useEffect(() => {
    if (loaded) return;
    let pending: string | null = null;
    let cancelled = false;
    const open = (initial: string) => {
      if (!requireAccount()) return;
      pending = initial;
      setOpening(true);
      const modulePromise = track !== "medicine" ? loadDentalSearch() : loadPalette();
      void modulePromise.then(() => {
        if (cancelled) return;
        setLoaded(true);
        setOpening(false);
      }).catch(() => {
        if (!cancelled) setOpening(false);
      });
    };
    const onOpen = (e: Event) => open(String((e as CustomEvent).detail ?? ""));
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open("");
      }
    };
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
      window.removeEventListener("keydown", onKey);
      if (pending !== null) (window as unknown as { __ompathSearchPending?: string }).__ompathSearchPending = pending;
    };
  }, [loaded, requireAccount, track]);

  return (
    <>
      {opening && !loaded && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/35 px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Opening search">
          <div className="flex w-full max-w-2xl items-center gap-3 rounded-xl border border-border bg-background px-5 py-4 shadow-2xl">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" aria-hidden="true" />
            <span className="text-sm font-medium text-foreground">Opening search…</span>
          </div>
        </div>
      )}
      {loaded && <Suspense fallback={null}>{track !== "medicine" ? <DentalSearch /> : <Palette />}</Suspense>}
    </>
  );
}
