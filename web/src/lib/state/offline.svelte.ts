import { send, setChangeHandler } from '../api/client';
import { listFavorites } from '../api/songs';
import type { User } from '../api/types';
import { filesOf } from '../offline/search';
import { clear, isSupported, saveFiles, saveLibrary } from '../offline/store';

/** Several changes in a row lead to one update. */
const DELAY = 1000;
const MAX_AGE = 10 * 60 * 1000;

type Status = 'unsupported' | 'saving' | 'saved' | 'incomplete';

/** Keeps the copy of the user's favorites on this device up to date. */
class OfflineFavorites {
  status = $state<Status>(isSupported ? 'saving' : 'unsupported');
  count = $state(0);
  /** Whether the service worker is set up. Without it the saved songs are there, but the app does not open. */
  canStart = $state(false);
  #user: User | undefined;
  #savedAt = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #abort = new AbortController();
  /** Runs one step after the other, so that nothing is written after clearing. */
  #queue: Promise<void> = Promise.resolve();

  constructor() {
    setChangeHandler(() => this.#schedule());
    if (isSupported) navigator.serviceWorker.ready.then(() => (this.canStart = true));
  }

  /** Other devices may have changed something in the meantime. */
  get isOld() {
    return Date.now() - this.#savedAt > MAX_AGE;
  }

  keep(user: User) {
    this.#user = user;
    this.#schedule(0);
  }

  /** Removes everything, because nobody is logged in any more. */
  forget() {
    this.#user = undefined;
    clearTimeout(this.#timer);
    this.#abort.abort();
    this.#queue = this.#queue.then(clear).catch((e) => console.error(e));
  }

  #schedule(delay = DELAY) {
    if (!isSupported || !this.#user) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#abort.abort();
      const { signal } = (this.#abort = new AbortController());
      this.#queue = this.#queue.then(() => this.#save(signal));
    }, delay);
  }

  async #save(signal: AbortSignal) {
    const user = this.#user;
    if (!user || signal.aborted) return;
    this.status = 'saving';
    try {
      const songs = await listFavorites();
      signal.throwIfAborted();
      await saveLibrary({ user, songs });
      this.count = songs.length;
      await saveFiles(filesOf(songs), (id) => send('GET', `/files/${id}`), signal);
      this.#savedAt = Date.now();
      this.status = 'saved';
    } catch (e) {
      if (signal.aborted) return;
      // Without a connection or room on the device. The next update tries again.
      console.warn('favorites not completely saved', e);
      this.status = 'incomplete';
    }
  }
}

export const offlineFavorites = new OfflineFavorites();
