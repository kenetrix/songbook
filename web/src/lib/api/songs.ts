import { request } from './client';
import type { Instrument, PlaySettings, Song, SongInput, SongSummary } from './types';

export interface SongFilter {
  query?: string;
  instrument?: Instrument | '';
  tag?: string;
  favoritesOnly?: boolean;
}

/** Longer than this, showing the copy on the device is better than waiting. */
const READ_TIMEOUT = 8000;

export function listSongs(filter: SongFilter): Promise<SongSummary[]> {
  const params = new URLSearchParams();
  if (filter.query?.trim()) params.set('q', filter.query.trim());
  if (filter.instrument) params.set('instrument', filter.instrument);
  if (filter.tag) params.set('tag', filter.tag);
  if (filter.favoritesOnly) params.set('favorite', 'true');
  return request('GET', `/songs?${params}`, undefined, READ_TIMEOUT);
}

/** All tags in use, in alphabetical order. */
export const listTags = () => request<string[]>('GET', '/tags', undefined, READ_TIMEOUT);

/** The complete favorites, to keep them on the device. */
export const listFavorites = () => request<Song[]>('GET', '/favorites');

export const getSong = (id: number) => request<Song>('GET', `/songs/${id}`, undefined, READ_TIMEOUT);
export const createSong = (input: SongInput) => request<Song>('POST', '/songs', input);
export const updateSong = (id: number, input: SongInput) => request<Song>('PUT', `/songs/${id}`, input);
export const deleteSong = (id: number) => request('DELETE', `/songs/${id}`);
export const setFavorite = (id: number, favorite: boolean) =>
  request('PUT', `/songs/${id}/favorite`, { favorite });
export const savePlaySettings = (songId: number, arrangementId: number, settings: PlaySettings) =>
  request('PUT', `/songs/${songId}/arrangements/${arrangementId}/play-settings`, settings);
