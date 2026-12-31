import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { MAIN, elsewhere } from "@/lib/hosts.js";
import { hereSite } from "@/lib/here";

/** Where a link of this page leads when its page belongs to another of our sites, or null. */
export function fullAddress(here: typeof hereSite, url: URL): string | null {
  if (!here) return null;
  // the name of the site in a header leads to the front of the main site
  if (url.pathname === "/" && here !== "study" && url.searchParams.has("study")) return `${MAIN}/`;
  const to = elsewhere(here, url.pathname, url.search);
  return to && new URL(to).host !== url.host ? to + url.hash : null;
}

/** Joins the sites: a link to a page that lives on another of our addresses goes straight there. */
export default function SiteLinks() {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    if (!hereSite) return;
    const follow = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.origin !== window.location.origin || a.hasAttribute("download")) return;
      const to = fullAddress(hereSite, new URL(a.href));
      if (!to) return;
      if (e.type !== "click" || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (a.target && a.target !== "_self")) { a.href = to; return; }
      e.preventDefault();
      window.location.assign(to);
    };
    document.addEventListener("click", follow, true);
    document.addEventListener("auxclick", follow, true);
    return () => { document.removeEventListener("click", follow, true); document.removeEventListener("auxclick", follow, true); };
  }, []);
  // a page opened by the code itself, not by a link
  useEffect(() => {
    const to = fullAddress(hereSite, new URL(pathname + search + hash, window.location.origin));
    if (to) window.location.replace(to);
  }, [pathname, search, hash]);
  return null;
}
