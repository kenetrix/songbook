// Lets the app start without a connection and shows the files of saved
// favorites. The build puts VERSION and SHELL (the files of the app) in front,
// see vite.config.ts. What is saved is decided in src/lib/state/offline.svelte.ts.

const SHELL_CACHE = `shell-${VERSION}`;
/** Same name as in src/lib/offline/store.ts. */
const FAVORITES_CACHE = 'favorites';
/** A weak connection must not keep the app from opening. */
const START_TIMEOUT = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)));
});

// A new version takes over once all pages of the old one are closed. Until then
// the old files are still needed.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('shell-') && name !== SHELL_CACHE) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (request.mode === 'navigate') {
    if (url.pathname === '/') event.respondWith(openApp(request));
  } else if (/^\/api\/files\/\d+$/.test(url.pathname)) {
    // The content of a file never changes. Files that are no longer allowed are
    // removed when the favorites are saved again.
    event.respondWith(savedOrFetched(FAVORITES_CACHE, request));
  } else if (!url.pathname.startsWith('/api/')) {
    event.respondWith(savedOrFetched(SHELL_CACHE, request));
  }
});

/**
 * Prefers the server, so that a new version shows up at once. The server never
 * refuses this page: a 403 comes from a proxy that only lets the home network in.
 */
async function openApp(request) {
  const saved = await caches.match('/', { cacheName: SHELL_CACHE });
  if (!saved) return fetch(request);
  const fetched = fetch(request).then(
    (response) => (response.status === 403 || response.status >= 500 ? saved : response),
    () => saved,
  );
  const timeout = new Promise((resolve) => setTimeout(resolve, START_TIMEOUT, saved));
  return Promise.race([fetched, timeout]);
}

async function savedOrFetched(cacheName, request) {
  return (await caches.match(request.url, { cacheName })) ?? fetch(request);
}
