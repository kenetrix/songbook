// The copy of the favorites on this device. It lives in the browser cache, so
// that the service worker can answer requests for files from it.
import { fileUrl } from '../api/files';
import type { Song, User } from '../api/types';

/** Same name as in service-worker.js. */
const CACHE = 'favorites';
const LIBRARY = '/offline/library';

export interface Library {
  /** Whose favorites these are. */
  user: User;
  songs: Song[];
}

/** Browsers offer the cache only over HTTPS and on localhost. */
export const isSupported = 'caches' in globalThis && 'serviceWorker' in navigator;

export async function loadLibrary(): Promise<Library | undefined> {
  if (!isSupported) return undefined;
  const saved = await caches.match(LIBRARY, { cacheName: CACHE });
  if (!saved) return undefined;
  const library = (await saved.json()) as Library;
  // Copies made before version 1.4.2 do not contain the instruments of the song.
  for (const song of library.songs) song.instruments ??= [...new Set(song.arrangements.map((a) => a.instrument))];
  return library;
}

export async function saveLibrary(library: Library) {
  const cache = await caches.open(CACHE);
  await cache.put(LIBRARY, Response.json(library));
}

/** Adds the missing files and removes those that are no longer needed. */
export async function saveFiles(ids: Set<number>, download: (id: number) => Promise<Response>, signal: AbortSignal) {
  const cache = await caches.open(CACHE);
  const wanted = new Set([...ids].map(fileUrl));
  const saved = new Set<string>();
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path === LIBRARY) continue;
    if (wanted.has(path)) saved.add(path);
    else await cache.delete(request);
  }
  for (const id of ids) {
    if (saved.has(fileUrl(id))) continue;
    const file = await download(id);
    signal.throwIfAborted();
    await cache.put(fileUrl(id), file);
  }
}

export async function clear() {
  if (isSupported) await caches.delete(CACHE);
}
