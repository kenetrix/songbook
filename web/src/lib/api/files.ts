import { ApiError, request, send } from './client';

/** Counterpart of MaxFileSize in internal/song/file.go. */
const maxFileSize = 5 * 1024 * 1024;

/** Address of a stored image. The browser asks the server each time whether it is still allowed. */
export const fileUrl = (id: number) => `/api/files/${id}`;

/** Stores a file and returns its ID for use in an arrangement. */
export async function uploadFile(file: File): Promise<number> {
  const form = new FormData();
  form.set('file', file);
  return (await request<{ id: number }>('POST', '/files', form)).id;
}

export async function downloadFile(id: number): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await (await send('GET', `/files/${id}`)).arrayBuffer());
}

/** Fails early instead of after a long upload. */
export function checkFileSize(file: File) {
  if (file.size > maxFileSize) throw new ApiError({ code: 'too_large' });
}
