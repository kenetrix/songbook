import type { SongFilter } from '../api/songs';
import type { Song, SongSummary } from '../api/types';

const words = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Finds songs like the server does: every word must begin a word of the title or artist. */
export function searchSongs(songs: Song[], filter: SongFilter): Song[] {
  const wanted = words(filter.query ?? '');
  return songs.filter((song) => {
    if (filter.instrument && !song.arrangements.some((a) => a.instrument === filter.instrument)) return false;
    if (filter.tag && !song.tags.includes(filter.tag)) return false;
    const present = words(`${song.title} ${song.artist}`);
    return wanted.every((start) => present.some((word) => word.startsWith(start)));
  });
}

export const tagsOf = (songs: Song[]): string[] =>
  [...new Set(songs.flatMap((song) => song.tags))].sort((a, b) => a.localeCompare(b, 'de'));

export function summarize(song: Song): SongSummary {
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    favorite: song.favorite,
    key: song.arrangements[0]?.key ?? '',
    instruments: [...new Set(song.arrangements.map((a) => a.instrument))],
  };
}

/** Everything that has to be on the device to show these songs. */
export function filesOf(songs: Song[]): Set<number> {
  return new Set(songs.flatMap((song) => song.arrangements.flatMap((a) => (a.fileId ? [a.fileId] : a.pages))));
}
