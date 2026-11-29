import { useEffect, useRef, useState } from "react";
import { siteSearch, type SiteHit, type SiteSearchOptions } from "@/lib/siteSearch";

interface State { hits: SiteHit[]; related: string[]; loading: boolean; searched: boolean }
const EMPTY: State = { hits: [], related: [], loading: false, searched: false };
const RESULT_TTL = 90_000;
const RESULT_LIMIT = 60;
const resultCache = new Map<string, { at: number; value: State }>();

/** Debounced, race-safe search with a short in-memory cache for repeated queries. */
export function useSiteSearch(query: string, opts: SiteSearchOptions = {}, enabled = true) {
  const [state, setState] = useState<State>(EMPTY);
  const request = useRef(0);
  const key = JSON.stringify(opts);

  useEffect(() => {
    const id = ++request.current;
    const q = query.trim();
    if (!enabled || q.length < 2) {
      setState(EMPTY);
      return () => { if (request.current === id) request.current++; };
    }

    const cacheKey = `${q.toLocaleLowerCase()}|${key}`;
    const cached = resultCache.get(cacheKey);
    if (cached && Date.now() - cached.at < RESULT_TTL) {
      setState(cached.value);
      return () => { if (request.current === id) request.current++; };
    }

    setState((s) => ({ ...s, loading: true }));
    const timer = window.setTimeout(() => {
      void siteSearch(q, opts)
        .then((r) => {
          if (id !== request.current) return;
          const value: State = { hits: r.hits, related: r.related, loading: false, searched: true };
          resultCache.set(cacheKey, { at: Date.now(), value });
          if (resultCache.size > RESULT_LIMIT) {
            const oldest = resultCache.keys().next().value;
            if (oldest) resultCache.delete(oldest);
          }
          setState(value);
        })
        .catch(() => {
          if (id === request.current) setState((s) => ({ ...s, loading: false, searched: true }));
        });
    }, 120);

    return () => {
      clearTimeout(timer);
      if (request.current === id) request.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, key, enabled]);

  return state;
}
