// SPDX-License-Identifier: AGPL-3.0-or-later
// The offline service worker: same-origin GET requests only, runtime-cached.
// - Navigations are served from the cached copy first and refreshed in the background, so a
//   page you have opened keeps working with the network off. The offline page answers only when
//   there is no cached copy and no network.
// - Hashed build assets (/_astro/*), OCR engines and dictionaries are cache-first: their
//   URLs never change in practice, so a cached copy is always correct.
// Nothing user-generated is ever stored: caches hold this site's own static files only.
const VERSION = 'opendrawer-v2';
const OFFLINE_URL = '/offline/';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.add(OFFLINE_URL)),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

const TOOL_PAYLOADS = new Set(['/quick-switcher.json', '/tool-index.json', '/tool-keywords.json']);

function isCacheFirstAsset(url) {
  return (
    url.pathname.startsWith('/_astro/') ||
    url.pathname.startsWith('/ocr/') ||
    url.pathname.startsWith('/standard-fonts/') ||
    url.pathname.startsWith('/dictionaries/') ||
    url.pathname === '/offline/' ||
    url.pathname.startsWith('/brand/') ||
    url.pathname === '/manifest.webmanifest'
  );
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request).then((response) => {
          if (response.ok) void cache.put(request, response.clone());
          return response;
        });
        if (cached) {
          // Refresh in the background; a failed refresh must not fail the visit.
          network.catch(() => undefined);
          return cached;
        }
        return network.catch(() => cache.match(OFFLINE_URL).then((page) => page ?? Response.error()));
      }),
    );
    return;
  }

  // The tool payloads: fresh when the network answers, remembered for when it does not, so the
  // palette and the home search both work with the network off after one visit.
  if (TOOL_PAYLOADS.has(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached ?? Response.error())),
    );
    return;
  }

  if (isCacheFirstAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copy));
          return response;
        });
      }),
    );
  }
});
