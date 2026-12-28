import { request } from './client';
import type { Song, SongInput, SongRequest, SongStatus } from './types';

export const listRequests = () => request<SongRequest[]>('GET', '/requests');
export const requestSong = (input: SongInput) => request<Song>('POST', '/requests', input);
export const withdrawRequest = (id: number) => request('DELETE', `/requests/${id}`);
export const reviewRequest = (id: number, status: Exclude<SongStatus, 'pending'>, note = '') =>
  request('PUT', `/requests/${id}/review`, { status, note });
