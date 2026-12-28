import { request } from './client';
import type { Instrument, PlaySettings, Song, SongInput, SongSummary } from './types';

export interface SongFilter {
  query?: string;
  instrument?: Instrument | '';
  favoritesOnly?: boolean;
}

export function listSongs(filter: SongFilter): Promise<SongSummary[]> {
  const params = new URLSearchParams();
  if (filter.query?.trim()) params.set('q', filter.query.trim());
  if (filter.instrument) params.set('instrument', filter.instrument);
  if (filter.favoritesOnly) params.set('favorite', 'true');
  return request('GET', `/songs?${params}`);
}

export const getSong = (id: number) => request<Song>('GET', `/songs/${id}`);
export const createSong = (input: SongInput) => request<Song>('POST', '/songs', input);
export const updateSong = (id: number, input: SongInput) => request<Song>('PUT', `/songs/${id}`, input);
export const deleteSong = (id: number) => request('DELETE', `/songs/${id}`);
export const setFavorite = (id: number, favorite: boolean) =>
  request('PUT', `/songs/${id}/favorite`, { favorite });
export const savePlaySettings = (songId: number, arrangementId: number, settings: PlaySettings) =>
  request('PUT', `/songs/${songId}/arrangements/${arrangementId}/play-settings`, settings);
