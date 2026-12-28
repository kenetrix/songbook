import type { Instrument } from '../api/types';

/** Search and filters of the song list. They survive while a song is open. */
export const listFilter = $state<{ query: string; instrument: Instrument | ''; tag: string; favoritesOnly: boolean }>({
  query: '',
  instrument: '',
  tag: '',
  favoritesOnly: false,
});
