import { siteRows, siteRpc } from "@/lib/site-data";
import { getPublishedArticleSummaries } from "@/lib/store";
import { saveYear, savedInfo, type SavedInfo } from "@/lib/savedYear";

/** Makes the app open without internet: the screens a student uses most are saved on the phone after the first start, with whatever this first page loaded. */
const SCREENS = [
  () => import("@/app/AppHome"), () => import("@/app/AppPractice"), () => import("@/app/AppMe"), () => import("@/pages/Blog"), () => import("@/pages/BlogPost"),
  () => import("@/pages/PapersLibrary"), () => import("@/pages/TopicPage"), () => import("@/pages/Flashcards"), () => import("@/pages/FlashcardStudy"), () => import("@/pages/McqHub"), () => import("@/pages/McqSet"),
];
const CACHE = "ompath-v12"; // the name in public/sw.js
const SAVE = /^\/(assets\/|api\/(data-cache|site-data))|\.(webp|png|jpe?g|svg|woff2)$/;

export const worthSaving = (href: string, origin: string) => { try { const u = new URL(href); return u.origin === origin && SAVE.test(u.pathname); } catch { return false; } };

/** The lists behind the tabs, so a saved year can be found and not only opened from a link. Asked for in exactly the way the pages ask. */
const lists = (year: number) => Promise.allSettled([
  siteRpc("exam_catalog"), siteRpc("category_counts"), siteRows("flashcard_sets", "id,title,slug,category,created_at,cards__len"),
  getPublishedArticleSummaries(), getPublishedArticleSummaries(`Year ${year}`),
]);

export async function saveForStudy(year: number, progress?: (percent: number) => void): Promise<SavedInfo> {
  const info = await saveYear(year, progress);
  void lists(year).then(keepOffline);
  return info;
}

/** On Wi-Fi the student's year is saved, and renewed twice a week, without asking. On mobile data they decide in the Me tab. */
export async function saveYearQuietly(year: number | null): Promise<void> {
  const line = (navigator as Navigator & { connection?: { type?: string; saveData?: boolean } }).connection;
  if (!year || !navigator.onLine || line?.type !== "wifi" || line.saveData) return;
  const info = await savedInfo();
  if (info?.year === year && Date.now() - info.at < 3 * 86_400_000) return;
  await saveForStudy(year).catch(() => undefined);
}

export async function keepOffline(): Promise<void> {
  if (!("serviceWorker" in navigator) || !("caches" in window) || !navigator.onLine) return;
  try {
    await Promise.race([navigator.serviceWorker.ready, new Promise((_, stop) => window.setTimeout(() => stop(new Error("no service worker")), 15000))]);
    await Promise.allSettled(SCREENS.map((load) => load()));
    const cache = await caches.open(CACHE);
    const saved = await cache.keys();
    const have = new Set(saved.map((r) => r.url));
    const seen = performance.getEntriesByType("resource").map((e) => e.name);
    const parts = [...document.querySelectorAll<HTMLLinkElement | HTMLScriptElement>("link[rel=modulepreload],link[rel=stylesheet],script[src]")].map((e) => "href" in e ? e.href : e.src);
    const missing = [...new Set([...seen, ...parts])].filter((u) => !have.has(u) && worthSaving(u, location.origin));
    for (let i = 0; i < missing.length; i += 6) await Promise.allSettled(missing.slice(i, i + 6).map((u) => cache.add(u)));
    // Files of older versions of the site pile up: keep the newest 500.
    const files = saved.filter((r) => new URL(r.url).pathname.startsWith("/assets/"));
    if (files.length > 700) await Promise.all(files.slice(0, files.length - 500).map((r) => cache.delete(r)));
  } catch { /* the phone has no room: the app still works with internet */ }
}
