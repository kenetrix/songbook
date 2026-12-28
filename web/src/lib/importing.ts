// Finds out what a chosen file is and reads it.
import { ApiError } from './api/client';
import { checkFileSize } from './api/files';
import type { ScoreInfo } from './music/score';
import { decodeText, readTextSong, type TextSong } from './music/textfile';
import { isPageFile, readPages } from './pages';

export type Imported =
  | { type: 'pages'; pages: Blob[] }
  | { type: 'text'; song: TextSong }
  | { type: 'score'; file: File; data: Uint8Array; score: ScoreInfo };

export async function parseScore(data: Uint8Array<ArrayBuffer>): Promise<ScoreInfo> {
  const { readScore } = await import('./music/score');
  try {
    return await readScore(data);
  } catch {
    throw new ApiError({ code: 'unsupported_file' });
  }
}

/** Several files are only possible for pages. Reports the page it is working on. */
export async function readImport(files: File[], onpage: (page: number) => void): Promise<Imported> {
  if (files.every(isPageFile)) return { type: 'pages', pages: await readPages(files, onpage) };
  const file = files[0]!;
  if (files.length > 1) throw new ApiError({ code: 'one_file_only' });
  checkFileSize(file);
  const data = new Uint8Array(await file.arrayBuffer());
  const text = decodeText(data);
  if (text !== undefined) return { type: 'text', song: readTextSong(text) };
  return { type: 'score', file, data, score: await parseScore(data) };
}
