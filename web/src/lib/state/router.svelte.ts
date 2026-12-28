import { tunableInstruments } from '../music/pitch';

// Routes live behind the #, so the server needs no special rules.

/** Everything the instrument menu offers. */
export const instrumentNames = [...tunableInstruments, 'metronome'] as const;
export type InstrumentName = (typeof instrumentNames)[number];

export type Route =
  | { page: 'songs' }
  | { page: 'instrument'; instrument: InstrumentName }
  | { page: 'account' }
  | { page: 'security' }
  | { page: 'new' }
  | { page: 'requests' }
  | { page: 'users' }
  | { page: 'invite'; token: string }
  | { page: 'song'; id: number }
  | { page: 'edit'; id: number };

export const paths = {
  songs: '#/',
  instrument: (name: InstrumentName) => `#/instrument/${name}`,
  account: '#/account',
  security: '#/account/security',
  new: '#/new',
  requests: '#/requests',
  users: '#/users',
  invite: (token: string) => `#/invite/${token}`,
  song: (id: number) => `#/song/${id}`,
  edit: (id: number) => `#/song/${id}/edit`,
};

export function parseRoute(hash: string): Route {
  const song = /^#\/song\/(\d+)(\/edit)?$/.exec(hash);
  if (song) return { page: song[2] ? 'edit' : 'song', id: Number(song[1]) };
  const invite = /^#\/invite\/(\w+)$/.exec(hash);
  if (invite) return { page: 'invite', token: invite[1]! };
  const instrument = instrumentNames.find((name) => hash === paths.instrument(name));
  if (instrument) return { page: 'instrument', instrument };
  if (hash === paths.account) return { page: 'account' };
  if (hash === paths.security) return { page: 'security' };
  if (hash === paths.new) return { page: 'new' };
  if (hash === paths.requests) return { page: 'requests' };
  if (hash === paths.users) return { page: 'users' };
  return { page: 'songs' };
}

/** Protects a page with unsaved input. */
export interface LeaveGuard {
  isActive(): boolean;
  confirm(): Promise<boolean>;
}

class Router {
  route = $state.raw<Route>(parseRoute(location.hash));
  guard: LeaveGuard | undefined;
  #hash = location.hash;

  constructor() {
    addEventListener('hashchange', () => this.#onHashChange());
  }

  async #onHashChange() {
    const target = location.hash;
    if (target === this.#hash) return;
    if (this.guard?.isActive()) {
      // Stay on the page while asking, then repeat the navigation.
      history.pushState(null, '', this.#hash || paths.songs);
      if (await this.guard.confirm()) {
        this.guard = undefined;
        this.replace(target || paths.songs);
      }
      return;
    }
    this.#hash = target;
    this.guard = undefined;
    this.route = parseRoute(target);
    scrollTo(0, 0);
  }

  /** Changes the page without "back" leading to the current one again. */
  replace(path: string) {
    location.replace(path);
  }
}

export const router = new Router();
