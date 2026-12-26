// Minimal, safe PWA Service Worker for ChurchOne installability
// Always bypasses cache for API routes, auth routes, and live HTML pages so posts & logins stay fresh across all devices.
const CACHE_NAME = "churchone-pwa-v2";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Never intercept or cache API calls, auth pages, or cross-origin requests
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/auth") ||
    req.mode === "navigate"
  ) {
    return;
  }

  // Network-first for static assets only
  event.respondWith(fetch(req).catch(() => caches.match(req)));
});
