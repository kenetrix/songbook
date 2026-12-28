import { ApiError, messageOf, request, setUnauthenticatedHandler } from '../api/client';
import type { User } from '../api/types';

type Status = 'loading' | 'signedIn' | 'signedOut' | 'unreachable';

class Session {
  status = $state<Status>('loading');
  user = $state.raw<User>();
  error = $state('');
  /** Only controls what is shown. The server enforces the permissions. */
  readonly isAdmin = $derived(this.user?.role === 'admin');

  constructor() {
    setUnauthenticatedHandler(() => this.end());
  }

  /** Checks on startup whether this device is still logged in. */
  async restore() {
    this.status = 'loading';
    try {
      this.start(await request<User>('GET', '/session'));
    } catch (e) {
      if (e instanceof ApiError && e.details.code === 'unauthenticated') return;
      this.error = messageOf(e);
      this.status = 'unreachable';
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
  }

  private end() {
    this.user = undefined;
    this.status = 'signedOut';
  }
}

export const session = new Session();
