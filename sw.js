/* NAIXBOX V9.1.1 service worker. World saves remain untouched in IndexedDB. */
const CACHE_PREFIX = "naixbox-shell-";
const CACHE_VERSION = "v9.3.1";
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;

// Every file required to boot the app offline must exist in the deployed repository.
const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./main.js",
  "./three.module.js",
  "./settings.js",
  "./blocks.js",
  "./character.js",
  "./world-storage.js",
  "./manifest.webmanifest",
  "./pwa.js",
  "./menu-panorama.js",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-512-maskable.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      // addAll is intentionally atomic: do not activate an incomplete offline shell.
      await cache.addAll(APP_SHELL);
    } catch (error) {
      await caches.delete(CACHE_NAME);
      console.error("NAIXBOX app-shell precache failed:", error);
      throw error;
    }
    // Activate the verified new shell without waiting for every old tab to close.
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clients) {
      client.postMessage({ type: "NAIXBOX_SW_READY", version: CACHE_VERSION });
    }
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Only cache this app's own origin.
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put("./index.html", response.clone()).catch(() => {});
        }
        return response;
      } catch (_) {
        return (await caches.match("./index.html")) ||
          (await caches.match("./")) ||
          Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response && response.ok && response.type === "basic") {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (_) {
      return Response.error();
    }
  })());
});

self.addEventListener("message", (event) => {
  if (!event.data) return;

  if (event.data.type === "NAIXBOX_SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (event.data.type === "NAIXBOX_GET_STATUS") {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE_NAME);
      const missing = [];
      for (const path of APP_SHELL) {
        const url = new URL(path, self.registration.scope).href;
        const response = await cache.match(url);
        if (!response) missing.push(path);
      }
      const result = {
        type: "NAIXBOX_STATUS",
        version: CACHE_VERSION,
        cacheName: CACHE_NAME,
        shellReady: missing.length === 0,
        cachedFiles: APP_SHELL.length - missing.length,
        totalFiles: APP_SHELL.length,
        missing
      };
      if (event.ports && event.ports[0]) event.ports[0].postMessage(result);
    })());
  }
});
