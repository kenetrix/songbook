// Lets the app start without a connection and shows the files of saved
// favorites. The build puts VERSION and SHELL (the files of the app) in front,
// see vite.config.ts. What is saved is decided in src/lib/state/offline.svelte.ts.

const SHELL_CACHE = `shell-${VERSION}`;
/** Same name as in src/lib/offline/store.ts. */
const FAVORITES_CACHE = 'favorites';
/** A weak connection must not keep the app from opening. */
const START_TIMEOUT = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(SHELL);
      // Phones rarely close the app completely, so a new version does not wait for it.
      await self.skipWaiting();
    })(),
  );
});

// Pages of the previous version may still be open and load more of its files.
// They stay until the next version.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((name) => name.startsWith('shell-') && name !== SHELL_CACHE);
      for (const name of old.slice(0, -1)) await caches.delete(name); // Oldest first.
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
    event.respondWith(shellFile(request));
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

/** Looks at the current version first, then at the previous one. */
async function shellFile(request) {
  return (await caches.match(request.url, { cacheName: SHELL_CACHE })) ?? (await previousFile(request)) ?? fetch(request);
}

async function previousFile(request) {
  for (const name of await caches.keys()) {
    const saved = name.startsWith('shell-') && (await caches.match(request.url, { cacheName: name }));
    if (saved) return saved;
  }
}

async function savedOrFetched(cacheName, request) {
  return (await caches.match(request.url, { cacheName })) ?? fetch(request);
}
