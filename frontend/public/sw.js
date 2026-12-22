// Service Worker untuk website Kemenag Barito Utara.
// Menggabungkan:
//   1. OneSignal Push Notification handler (via importScripts di bawah)
//   2. PWA Caching Strategy (cache-first static, network-first navigation)
//
// PENTING: importScripts OneSignal HARUS ada di baris paling atas agar
// handler push & notificationclick OneSignal terdaftar sebelum fetch handler kita.
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");

// Strategi caching:
// - Navigation request: network-first dengan fallback ke cache.
// - Static asset (/_astro/*, images): cache-first dengan revalidate.
// - API: network-first tanpa fallback cache (kecuali offline sederhana).

const CACHE_VERSION = "v5";
const STATIC_CACHE = `static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `runtime-${CACHE_VERSION}`;
const MEDIA_CACHE = `media-${CACHE_VERSION}`;
const MAX_MEDIA_ENTRIES = 60;
const OFFLINE_URL = "/offline.html";

const PRECACHE_URLS = [
  OFFLINE_URL,
  "/",
  "/manifest.webmanifest",
  "/assets/branding/kemenag.svg",
  "/assets/icons/kemenag-192.png",
  "/assets/icons/kemenag-maskable-192.png",
  "/assets/icons/kemenag-512.png",
  "/assets/icons/kemenag-maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) => key !== STATIC_CACHE && key !== RUNTIME_CACHE && key !== MEDIA_CACHE,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_astro/") ||
    /\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff2?|ttf)$/i.test(url.pathname)
  );
}

function isPocketBaseMedia(url) {
  return (
    (url.hostname.includes("kemenag-baritoutara.com") || url.hostname.includes("localhost")) &&
    url.pathname.includes("/api/files/")
  );
}

function isHeavyDocumentOrVideo(pathname) {
  return /\.(?:pdf|mp4|webm|mov|avi|zip|rar|docx?|xlsx?)$/i.test(pathname);
}

async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.length - maxEntries;
  await Promise.all(keys.slice(0, excess).map((k) => cache.delete(k)));
}

function isApiRequest(url) {
  return url.pathname.startsWith("/api/");
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Caching terbatas hanya untuk gambar/media ringan PocketBase (kecualikan PDF & video besar)
  if (isPocketBaseMedia(url)) {
    if (isHeavyDocumentOrVideo(url.pathname)) {
      return;
    }
    event.respondWith(
      (async () => {
        const cache = await caches.open(MEDIA_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const fresh = await fetch(request);
          if (fresh && fresh.ok) {
            await cache.put(request, fresh.clone());
            trimCache(cache, MAX_MEDIA_ENTRIES).catch(() => {});
          }
          return fresh;
        } catch {
          return cached || Response.error();
        }
      })(),
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Jangan pakai SW untuk admin (agar selalu fresh).
  if (url.pathname.startsWith("/admin")) return;

  // Strategi Network-First untuk navigasi halaman:
  // Selalu minta HTML terbaru dari network/server terlebih dahulu agar user selalu melihat tampilan terupdate.
  // Jika offline, baru tampilkan cache atau halaman offline.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          if (fresh && fresh.ok) {
            const cache = await caches.open(RUNTIME_CACHE);
            cache.put(request, fresh.clone());
          }
          return fresh;
        } catch {
          const cached = await caches.match(request, { ignoreSearch: true });
          if (cached) return cached;
          const offline = await caches.match(OFFLINE_URL);
          return (
            offline ||
            new Response("Offline", {
              status: 503,
              headers: { "Content-Type": "text/plain" },
            })
          );
        }
      })(),
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(STATIC_CACHE);
          cache.put(request, fresh.clone());
          return fresh;
        } catch {
          return cached || Response.error();
        }
      })(),
    );
    return;
  }

  if (isApiRequest(url)) {
    event.respondWith(fetch(request).catch(() => Response.error()));
    return;
  }
});
