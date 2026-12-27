// Privacy-conscious, first-party analytics. Page and search reports are stored as daily aggregates.
// Registered-user activity is limited to daily learning totals; no per-user page history or answer text is collected.
import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

const ID_KEY = "ompath_vid";
const isBot = () => typeof navigator === "undefined" || /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp|telegram/i.test(navigator.userAgent) || (navigator as Navigator & { webdriver?: boolean }).webdriver === true;

function visitorId(): string {
  try {
    let v = localStorage.getItem(ID_KEY);
    if (!v || v.length < 8) { v = (crypto.randomUUID?.() ?? `${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/-/g, "").slice(0, 32); localStorage.setItem(ID_KEY, v); }
    return v;
  } catch { return ""; }
}
const device = () => (window.innerWidth < 768 ? "phone" : window.innerWidth < 1100 ? "tablet" : "desktop");
const sourceKind = () => {
  const ref = document.referrer;
  if (!ref) return "direct";
  try {
    const host = new URL(ref).hostname.toLowerCase();
    if (host.includes("google.")) return "google";
    if (host.includes("bing.")) return "bing";
    if (/facebook|instagram|tiktok|x\.com|twitter|linkedin|reddit|t\.co/.test(host)) return "social";
    return "referral";
  } catch { return "direct"; }
};

/** A page is counted once its reader does something. Robots open a page and leave without touching it, and they had swollen the visitor count to thousands a week. */
let touched = false;
const waiting: (() => void)[] = [];
const whenTouched = (work: () => void) => { if (touched) work(); else if (waiting.length < 20) waiting.push(work); };
if (typeof window !== "undefined") {
  const signs = ["pointerdown", "pointermove", "touchstart", "keydown", "wheel"] as const;
  const first = (event: Event) => {
    if (!event.isTrusted) return;
    touched = true;
    signs.forEach((name) => window.removeEventListener(name, first));
    waiting.splice(0).forEach((work) => work());
  };
  signs.forEach((name) => window.addEventListener(name, first, { passive: true }));
}

let off = false;
let lastHeartbeatAt = 0;
async function send(beat: boolean, path: string) {
  if (off || !touched || isBot() || document.visibilityState === "hidden") return;
  const now = Date.now();
  if (beat && now - lastHeartbeatAt < 20_000) return;
  if (beat) lastHeartbeatAt = now;
  const visitor = visitorId();
  if (!visitor) return;
  try {
    const { error } = await (supabase as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<{ error: { code?: string } | null }> })
      .rpc("track_visit", { p_visitor: visitor, p_path: path.slice(0, 200), p_device: device(), p_ref: null, p_beat: beat });
    if (error && (error.code === "PGRST202" || error.code === "42883")) { off = true; return; }
    if (!beat) {
      await (supabase as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> })
        .rpc("track_site_page_view", { p_path: path.slice(0, 200), p_device: device(), p_source: sourceKind() });
    }
  } catch { /* analytics must never get in the way of study */ }
}

/** Learning events store only daily totals. Search phrases are stored separately as anonymised aggregates. */
export async function trackEngagement(
  eventName: "search" | "course_open" | "resource_open" | "mcq_answer" | "flashcard_review" | "exam_start" | "exam_complete",
  properties: Record<string, unknown> = {},
) {
  if (off || isBot()) return;
  try {
    const rpc = (supabase as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> }).rpc;
    if (eventName === "search" && typeof properties.query === "string") {
      await rpc("track_site_search", { p_query: properties.query.slice(0, 100), p_results_count: Number(properties.results_count ?? 0) });
    }
    await rpc("track_site_event", { p_visitor: visitorId() || "aggregate-only", p_event_name: eventName, p_path: window.location.pathname.slice(0, 200), p_properties: {} });
  } catch { /* analytics must never interrupt study */ }
}

/** Mount once, inside the router. */
export function useVisitCounter() {
  const { pathname } = useLocation();
  const last = useRef({ path: "", at: 0 });
  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    const now = Date.now();
    if (last.current.path === pathname && now - last.current.at < 20_000) return;
    last.current = { path: pathname, at: now };
    whenTouched(() => void send(false, pathname));
    if (pathname.startsWith("/year/") || pathname.startsWith("/library/") || pathname.startsWith("/course-outlines") || pathname.startsWith("/dental/")) {
      whenTouched(() => void trackEngagement("course_open"));
    } else if (pathname.startsWith("/blog/") || pathname.startsWith("/topic/") || pathname.startsWith("/notes/") || pathname.startsWith("/mcqs/") || pathname.startsWith("/flashcards/") || pathname.startsWith("/papers/") || pathname.startsWith("/books/")) {
      whenTouched(() => void trackEngagement("resource_open"));
    }
  }, [pathname]);
  useEffect(() => {
    const heartbeat = () => {
      if (document.visibilityState === "visible" && !window.location.pathname.startsWith("/admin")) void send(true, window.location.pathname);
    };
    const onVisibility = () => { if (document.visibilityState === "visible") heartbeat(); };
    const onNavClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest("nav a, header a, [role='navigation'] a, [data-analytics-nav]") as HTMLElement | null : null;
      if (!target) return;
      const href = target.getAttribute("href") || target.getAttribute("data-analytics-nav") || "";
      if (!href || href.startsWith("/admin") || href.startsWith("#") || href.startsWith("mailto:")) return;
      const label = (target.getAttribute("aria-label") || target.textContent || href).replace(/\s+/g, " ").trim().slice(0, 60);
      if (!label) return;
      void (supabase as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<unknown> }).rpc("track_site_navigation", { p_label: label, p_target: href.slice(0, 160) });
    };
    window.addEventListener("focus", heartbeat);
    window.addEventListener("pageshow", heartbeat);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("click", onNavClick, true);
    const t = window.setInterval(heartbeat, 30_000);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("focus", heartbeat);
      window.removeEventListener("pageshow", heartbeat);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("click", onNavClick, true);
    };
  }, []);
}
