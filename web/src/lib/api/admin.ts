import { request } from './client';
import type { Instrument } from './types';

// Counterpart of internal/httpapi/admin.go.

/** A song of the free collection. */
export interface Piece {
  id: string;
  title: string;
  artist: string;
  instrument: Instrument;
  tags: string[];
  /** Whether the library already contains it. */
  added: boolean;
}

export const listCollection = () => request<Piece[]>('GET', '/collection');
export const addFromCollection = (ids: string[]) => request('POST', '/collection', { ids });

export interface UpdateStatus {
  /** The version that is running. */
  current: string;
  /** Whether this server can update itself. */
  supported: boolean;
  phase: 'idle' | 'running' | 'done' | 'failed';
  /** The version the latest update was about, if known. */
  version: string;
  reason: '' | 'download' | 'damaged' | 'start' | 'internal';
}

export const getUpdate = () => request<UpdateStatus>('GET', '/update', undefined, 8000);
export const getLatestVersion = () => request<{ version: string; newer: boolean }>('GET', '/update/latest');
export const startUpdate = () => request('POST', '/update');
