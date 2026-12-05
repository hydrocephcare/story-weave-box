// OmpathStudy Service Worker - v10.
//  - Pages: network-first, so a deploy is picked up at once; the cached copy is only for offline.
//  - Built files in /assets/: cache-first. Their names contain a fingerprint of their content, so a cached file is never out of date,
//    and a returning student gets the whole app from their phone instead of downloading it again.
//  - Database reads: network-first, but if the network is slow (over 3 seconds) and there is a saved copy, the saved copy is shown at once.
//    An empty answer is never saved, so a database migration cannot blank the site.
const CACHE_NAME = "ompath-v13";
const API_CACHE = "ompath-api-v8";
const SLOW_MS = 3000;
const STATIC_ASSETS = ["/", "/index.html", "/manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== API_CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

const keep = (cacheName, request, response) => { // a built file must never be saved as a web page (a deploy in progress can answer with one)
  const asset = new URL(request.url).pathname.startsWith("/assets/") && /^text[/]html/i.test(response?.headers?.get("content-type") || "");
  if (response && response.ok && !asset) { const copy = response.clone(); caches.open(cacheName).then((c) => c.put(request, copy)).catch(() => undefined); } return response; };

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  if (url.protocol !== "http:" && url.protocol !== "https:") return; // extensions and devtools: not ours to cache
  if (url.pathname.startsWith("/~oauth")) return;

  // Neon Data API and legacy Supabase REST reads. The Neon Data API uses
  // PostgREST-compatible /rest/v1/ routes on an apirest.*.neon.tech host.
  // Previously those requests fell through to an unbounded fetch(), leaving
  // the browser's connection slots occupied indefinitely when the API stalled.
  const isDataApi = url.pathname.includes("/rest/v1/") &&
    (url.hostname.includes("supabase") || url.hostname.includes(".apirest.") || url.hostname.endsWith(".neon.tech"));
  if (isDataApi) {
    event.respondWith((async () => {
      const cache = await caches.open(API_CACHE);
      const authorization = event.request.headers.get("authorization") || "";
      const signedIn = /^Bearer\s+eyJ/i.test(authorization);
      const cached = signedIn ? null : await cache.match(event.request);
      const age = cached ? (Date.now() - Date.parse(cached.headers.get("date") || "")) / 1000 : Infinity;

      // Serve a fresh public catalogue immediately. Private/student-specific
      // responses are never served from this shared cache.
      if (cached && age >= 0 && age < 600) return cached;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000);
      const network = fetch(new Request(event.request, { signal: controller.signal }))
        .then((response) => {
          clearTimeout(timeoutId);
          // A transient Neon gateway failure should not replace a usable public
          // catalogue copy with an error page.
          if (!response.ok && [502, 503, 504].includes(response.status) && cached) return cached;
          if (response.ok && !signedIn) {
            const copy = response.clone();
            void copy.text().then((body) => {
              if (body && body !== "[]" && body !== "null") return cache.put(event.request, response.clone());
            }).catch(() => undefined);
          }
          return response;
        })
        .catch(() => {
          clearTimeout(timeoutId);
          if (cached) return cached;
          return new Response(JSON.stringify({ error: "The study data service did not respond within 30 seconds. Please retry shortly." }), {
            status: 504,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Retry-After": "3", "X-Ompath-Timeout": "1" },
          });
        });

      // If an older cached copy exists, release the page after 3 seconds
      // rather than keeping the whole app waiting for a slow API.
      if (cached) {
        const slowFallback = new Promise((resolve) => setTimeout(() => resolve(cached.clone()), SLOW_MS));
        return Promise.race([network, slowFallback]).catch(() => cached);
      }
      return network;
    })());
    return;
  }
  if (url.hostname.includes("supabase") || url.hostname.endsWith(".neon.tech")) return; // auth and functions go straight to the network

  // Pages
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((response) => keep(CACHE_NAME, event.request, response))
        .catch(() => caches.match(event.request).then((r) => r || caches.match("/")).then((r) => r || new Response("Offline", { status: 503 })))
    );
    return;
  }

  // Fingerprinted app files: cache-first
  if (url.origin === self.location.origin && url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request).then((response) => keep(CACHE_NAME, event.request, response)).catch(() => new Response("", { status: 503 })))
    );
    return;
  }

  // Other scripts and styles: network-first
  if (/\.(js|css)$/.test(url.pathname)) {
    event.respondWith(fetch(event.request).then((response) => keep(CACHE_NAME, event.request, response)).catch(() => caches.match(event.request).then((r) => r || new Response("", { status: 503 }))));
    return;
  }

  // Images and fonts: cache-first
  if (/\.(png|jpg|jpeg|svg|ico|woff2?|webp|gif|avif)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request).then((response) => keep(CACHE_NAME, event.request, response)).catch(() => new Response("", { status: 503 })))
    );
    return;
  }

  // Everything else: network-first
  event.respondWith(fetch(event.request).then((response) => keep(CACHE_NAME, event.request, response)).catch(() => caches.match(event.request).then((r) => r || new Response("", { status: 503 }))));
});
