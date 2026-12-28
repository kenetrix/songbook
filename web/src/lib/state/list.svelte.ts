import type { Instrument } from '../api/types';

/** Search and filters of the song list. They survive while a song is open. */
export const listFilter = $state<{ query: string; instrument: Instrument | ''; favoritesOnly: boolean }>({
  query: '',
  instrument: '',
  favoritesOnly: false,
});
