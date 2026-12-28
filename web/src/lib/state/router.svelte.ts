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
  | { page: 'userName' }
  | { page: 'devices' }
  | { page: 'new' }
  | { page: 'requests' }
  | { page: 'users' }
  | { page: 'update' }
  | { page: 'sso' }
  | { page: 'invite'; token: string }
  | { page: 'song'; id: number }
  | { page: 'edit'; id: number };

export const paths = {
  songs: '#/',
  instrument: (name: InstrumentName) => `#/instrument/${name}`,
  account: '#/account',
  security: '#/account/security',
  userName: '#/account/name',
  devices: '#/account/devices',
  new: '#/new',
  requests: '#/requests',
  users: '#/users',
  update: '#/update',
  sso: '#/sso',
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
  if (hash === paths.userName) return { page: 'userName' };
  if (hash === paths.devices) return { page: 'devices' };
  if (hash === paths.new) return { page: 'new' };
  if (hash === paths.requests) return { page: 'requests' };
  if (hash === paths.users) return { page: 'users' };
  if (hash === paths.update) return { page: 'update' };
  if (hash === paths.sso) return { page: 'sso' };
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
  #hash = location.hash || paths.songs;
  #previous: string | undefined;
  /** How far these pages were scrolled, to return to the same place. */
  #scrolls: Partial<Record<Route['page'], number>> = {};

  constructor() {
    addEventListener('hashchange', () => this.#onHashChange());
  }

  async #onHashChange() {
    const target = location.hash || paths.songs;
    if (target === this.#hash) return;
    if (this.guard?.isActive()) {
      // Stay on the page while asking, then repeat the navigation.
      history.pushState(null, '', this.#hash);
      if (await this.guard.confirm()) {
        this.guard = undefined;
        this.replace(target);
      }
      return;
    }
    this.#scrolls[this.route.page] = scrollY;
    this.#previous = this.#hash;
    this.#hash = target;
    this.guard = undefined;
    this.route = parseRoute(target);
    scrollTo(0, 0);
  }

  /** Returns to where the current page was last left. Called once its content is there. */
  restoreScroll() {
    scrollTo(0, this.#scrolls[this.route.page] ?? 0);
  }

  /** Lets a page start at the top again. */
  forgetScroll(page: Route['page']) {
    delete this.#scrolls[page];
  }

  /** Goes up to the page at this path, like the back button if that is where the user came from. */
  back(path: string) {
    if (this.#previous === path) history.back();
    else this.replace(path);
  }

  /** Handles a click on a link that leads up. Opening it in a new tab still works. */
  followBack(event: MouseEvent, path: string) {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    this.back(path);
  }

  /** Changes the page without "back" leading to the current one again. */
  replace(path: string) {
    location.replace(path);
  }
}

export const router = new Router();
