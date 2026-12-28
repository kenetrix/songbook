import type { Instrument } from '../api/types';
import { t } from '../i18n';
import { connection } from './connection.svelte';

/** Search and filters of the song list. They survive while a song is open. */
export const listFilter = $state<{ query: string; instrument: Instrument | ''; tag: string; favoritesOnly: boolean }>({
  query: '',
  instrument: '',
  tag: '',
  favoritesOnly: false,
});

/** Whether the list is limited to favorites. Without a connection there is nothing else to choose. */
export const showsFavorites = () => listFilter.favoritesOnly && !connection.offline;

export const listTitle = () => (showsFavorites() ? t.list.favorites : t.nav.songs);
