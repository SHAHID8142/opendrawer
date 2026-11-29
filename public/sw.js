// SPDX-License-Identifier: AGPL-3.0-or-later
// The offline service worker: same-origin GET requests only, runtime-cached.
// - Navigations go network-first so updates land; when the network is gone the cached
//   offline page answers.
// - Hashed build assets (/_astro/*), OCR engines and dictionaries are cache-first: their
//   URLs never change in practice, so a cached copy is always correct.
// Nothing user-generated is ever stored: caches hold this site's own static files only.
const VERSION = 'opendrawer-v1';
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
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(OFFLINE_URL).then((cached) => cached ?? Response.error())),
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
