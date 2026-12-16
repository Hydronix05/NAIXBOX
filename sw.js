/* NAIXBOX V9.1.1 service worker. World saves remain untouched in IndexedDB. */
const CACHE_PREFIX = "naixbox-shell-";
const CACHE_VERSION = "v9.3.2";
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
  if (url.origin !== self.location.origin) return;

  // OFFLINE-FIRST navigation: never wait for a network timeout before
  // opening the installed game. The complete app shell is precached at install.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cachedPage =
        await cache.match(request, { ignoreSearch: true }) ||
        await cache.match(new URL("./index.html", self.registration.scope).href) ||
        await cache.match(new URL("./", self.registration.scope).href);

      if (cachedPage) {
        // Refresh the cached page in the background when a connection exists.
        event.waitUntil((async () => {
          try {
            const response = await fetch(request);
            if (response && response.ok) {
              await cache.put(
                new URL("./index.html", self.registration.scope).href,
                response.clone()
              );
            }
          } catch (_) {
            // Offline is expected; the cached game remains available.
          }
        })());
        return cachedPage;
      }

      // First-ever launch still gets a network attempt if no shell is cached.
      try {
        return await fetch(request);
      } catch (_) {
        return new Response(
          "NAIXBOX is not ready for offline use yet. Open it once while connected to finish installing the offline files.",
          { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
        );
      }
    })());
    return;
  }

  // App files are cache-first. Ignore query strings so cache-busting URLs
  // cannot accidentally bypass the precached local JavaScript/CSS modules.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response && response.ok && response.type === "basic") {
        await cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (_) {
      return new Response(
        "NAIXBOX offline file is missing from the app cache: " + url.pathname,
        { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
      );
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
