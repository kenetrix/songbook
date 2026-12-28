import { savePlaySettings } from '../api/songs';
import type { Arrangement, PlaySettings } from '../api/types';

const SAVE_DELAY = 500;
const DEFAULT_SPEED = 5;
export const MAX_TRANSPOSE = 11;
export const MAX_SPEED = 20;
/** Higher up there is hardly room to play. */
export const MAX_CAPO = 11;

const unchanged: PlaySettings = { transpose: 0, capo: null, scrollSpeed: 0 };

/** How the user plays the arrangements of one song. Saves changes shortly after. */
export class SongPlaySettings {
  #songId: number;
  #values = $state<Record<number, PlaySettings>>({});
  #onError: (error: unknown) => void;
  #unsaved = new Set<number>();
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(songId: number, values: Record<number, PlaySettings>, onError: (error: unknown) => void) {
    this.#songId = songId;
    this.#values = values;
    this.#onError = onError;
  }

  /** The settings for an arrangement, with everything not chosen filled in. */
  of(arrangement: Arrangement) {
    const { transpose, capo, scrollSpeed } = this.#values[arrangement.id] ?? unchanged;
    // Only a guitar has a capo.
    const writtenCapo = arrangement.instrument === 'guitar' ? arrangement.capo : 0;
    const currentCapo = arrangement.instrument === 'guitar' ? (capo ?? writtenCapo) : 0;
    return {
      transpose,
      capo: currentCapo,
      speed: scrollSpeed || DEFAULT_SPEED,
      /** Semitones to move the written chords: a capo further up needs lower shapes. */
      shift: transpose + writtenCapo - currentCapo,
    };
  }

  change(arrangement: Arrangement, patch: Partial<PlaySettings>) {
    const next = { ...(this.#values[arrangement.id] ?? unchanged), ...patch };
    // Without an own choice, later corrections of the song still apply.
    if (next.capo === arrangement.capo) next.capo = null;
    this.#values[arrangement.id] = next;
    this.#unsaved.add(arrangement.id);
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.flush(), SAVE_DELAY);
  }

  /** Saves right away what is still waiting. */
  flush() {
    clearTimeout(this.#timer);
    for (const id of this.#unsaved) {
      savePlaySettings(this.#songId, id, this.#values[id]!).catch(this.#onError);
    }
    this.#unsaved.clear();
  }
}
