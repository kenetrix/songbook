import { ApiError, messageOf, request, setUnauthenticatedHandler } from '../api/client';
import type { User } from '../api/types';
import { loadLibrary } from '../offline/store';
import { connection } from './connection.svelte';
import { offlineFavorites } from './offline.svelte';

/** Longer than this, the app opens with the copy on the device. */
const START_TIMEOUT = 4000;
const RETRY_INTERVAL = 15_000;

type Status = 'loading' | 'signedIn' | 'signedOut' | 'unreachable';

class Session {
  status = $state<Status>('loading');
  user = $state.raw<User>();
  error = $state('');
  /** Only controls what is shown. The server enforces the permissions. */
  readonly isAdmin = $derived(this.user?.role === 'admin');

  constructor() {
    setUnauthenticatedHandler(() => this.end());
    addEventListener('online', () => this.#recheck());
    addEventListener('offline', () => this.#recheck());
    addEventListener('visibilitychange', () => {
      if (!document.hidden && (connection.offline || offlineFavorites.isOld)) this.#recheck();
    });
    setInterval(() => {
      if (!document.hidden && connection.offline) this.#recheck();
    }, RETRY_INTERVAL);
  }

  /** Checks on startup whether this device is still logged in. */
  async restore() {
    this.status = 'loading';
    try {
      this.start(await this.#load());
    } catch (e) {
      if (e instanceof ApiError && e.details.code === 'unauthenticated') return;
      const saved = connection.offline ? await loadLibrary().catch(() => undefined) : undefined;
      if (saved) {
        this.user = saved.user;
        this.status = 'signedIn';
        return;
      }
      this.error = messageOf(e);
      this.status = 'unreachable';
    }
  }

  #load = () => request<User>('GET', '/session', undefined, START_TIMEOUT);

  /** Finds out whether the server is back and brings everything up to date. */
  async #recheck() {
    if (this.status !== 'signedIn') return;
    try {
      const user = await this.#load();
      // Logging out in the meantime counts more.
      if (this.status === 'signedIn') this.start(user);
    } catch {
      // Still no connection, or the login has expired and the handler ended the session.
    }
  }

  /** Fails with code_required if the account has a second factor and the code is missing. */
  async login(name: string, password: string, code: string) {
    this.start(await request<User>('POST', '/session', { name, password, code }));
  }

  async logout() {
    await request('DELETE', '/session');
    this.end();
  }

  /** Takes over a user the server has just logged in. */
  start(user: User) {
    this.user = user;
    this.status = 'signedIn';
    offlineFavorites.keep(user);
  }

  private end() {
    offlineFavorites.forget();
    this.user = undefined;
    this.status = 'signedOut';
  }
}

export const session = new Session();
