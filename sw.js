"use strict";

/*
 * Cache do app shell apenas.
 *
 * Requisições de mídia (links diretos, segmentos HLS) nunca são interceptadas
 * nem gravadas: elas podem ser grandes, vir de outra origem e mudar a cada
 * segundo, e o Cache Storage não tem limite próprio. Também ignoramos
 * requisições com Range, usadas para seek.
 */

const CACHE = "aliveplayer-pwa-v2";
const SHELL_PATHS = new Set([
  "/",
  "/player.html",
  "/player.css",
  "/player.js",
  "/core.js",
  "/metadata.js",
  "/lyrics.js",
  "/manifest.webmanifest",
  "/icons/icon96.png",
  "/icons/icon128.png",
  "/icons/icon192.png",
  "/icons/icon512.png",
  "/icons/icon512-maskable.png",
  "/icons/icon.svg",
  "/vendor/hls.min.js"
]);

async function cacheSafely(cache, request, response) {
  try {
    await cache.put(request, response);
  } catch {
    // Cota cheia ou resposta não armazenável: seguir servindo normalmente.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // Um asset ausente não pode invalidar a instalação inteira.
      Promise.all(
        [...SHELL_PATHS].map((path) => cache.add(path).catch(() => {}))
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;
  if (request.headers.has("range")) return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cacheSafely(cache, request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const shell = (await caches.match("/player.html")) || (await caches.match("/"));
          return shell || new Response("Offline", { status: 503, statusText: "Offline" });
        })
    );
    return;
  }

  if (!SHELL_PATHS.has(url.pathname)) return;
  if (request.destination === "audio" || request.destination === "video") return;

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cacheSafely(cache, request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || network;
    })
  );
});
