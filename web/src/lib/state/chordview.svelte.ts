import type { Instrument } from '../api/types';

const STORAGE_KEY = 'chord-instrument';

/** Whether chords are shown for guitar or piano, if a song is for both. Stored per device. */
class ChordView {
  #instrument = $state<Instrument>(localStorage.getItem(STORAGE_KEY) === 'piano' ? 'piano' : 'guitar');

  get instrument() {
    return this.#instrument;
  }

  set instrument(value: Instrument) {
    this.#instrument = value;
    localStorage.setItem(STORAGE_KEY, value);
  }
}

export const chordView = new ChordView();
