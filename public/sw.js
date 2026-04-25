const CACHE_NAME = "francja-2026-v4";
const STATIC_ASSETS = [
  "/",
  "/manifest.json",
  "/icon.svg",
  "/tickets/chambord-horse-show.pdf",
  "/tickets/villandry-zamek-bilety.pdf",
  "/tickets/rochemenier-confirmation.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  const isTicket = url.pathname.startsWith("/tickets/");

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(event.request);
      if (isTicket && cached) return cached;

      try {
        const response = await fetch(event.request);
        cache.put(event.request, response.clone());
        return response;
      } catch {
        if (cached) return cached;
        throw new Error("Offline and no cached response available.");
      }
    }),
  );
});
