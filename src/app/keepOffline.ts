/** Makes the app open without internet: the screens a student uses most are saved on the phone after the first start, with whatever this first page loaded. */
const SCREENS = [
  () => import("@/app/AppHome"), () => import("@/app/AppPractice"), () => import("@/app/AppMe"), () => import("@/pages/Blog"), () => import("@/pages/BlogPost"),
  () => import("@/pages/PapersLibrary"), () => import("@/pages/TopicPage"), () => import("@/pages/Flashcards"), () => import("@/pages/FlashcardStudy"), () => import("@/pages/McqHub"), () => import("@/pages/McqSet"),
];
const CACHE = "ompath-v12"; // the name in public/sw.js
const SAVE = /^\/(assets\/|api\/(data-cache|site-data))|\.(webp|png|jpe?g|svg|woff2)$/;

export const worthSaving = (href: string, origin: string) => { try { const u = new URL(href); return u.origin === origin && SAVE.test(u.pathname); } catch { return false; } };

export async function keepOffline(): Promise<void> {
  if (!("serviceWorker" in navigator) || !("caches" in window) || !navigator.onLine) return;
  try {
    await navigator.serviceWorker.ready;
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
