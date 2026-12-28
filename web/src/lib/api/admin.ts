import { request } from './client';

// Counterpart of internal/httpapi/admin.go.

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
