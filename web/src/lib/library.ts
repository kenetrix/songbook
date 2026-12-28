// Reads songs from the server or, without a connection, from this device.
import { ApiError } from './api/client';
import { getSong, listSongs, listTags, type SongFilter } from './api/songs';
import type { Song, SongSummary } from './api/types';
import { searchSongs, summarize, tagsOf } from './offline/search';
import { loadLibrary } from './offline/store';
import { connection } from './state/connection.svelte';

async function fromServerOr<T>(read: () => Promise<T>, readSaved: () => Promise<T>): Promise<T> {
  // Do not wait for a server that was gone a moment ago. The session keeps
  // checking whether it is back.
  if (connection.offline) return readSaved();
  try {
    return await read();
  } catch (e) {
    if (e instanceof ApiError && e.details.code === 'offline') return readSaved();
    throw e;
  }
}

/** Without a connection these are only favorites. */
export const findSongs = (filter: SongFilter): Promise<SongSummary[]> =>
  fromServerOr(
    () => listSongs(filter),
    async () => searchSongs((await loadLibrary())?.songs ?? [], filter).map(summarize),
  );

export const findTags = (): Promise<string[]> =>
  fromServerOr(listTags, async () => tagsOf((await loadLibrary())?.songs ?? []));

export const openSong = (id: number): Promise<Song> =>
  fromServerOr(
    () => getSong(id),
    async () => {
      const saved = (await loadLibrary())?.songs.find((song) => song.id === id);
      if (!saved) throw new ApiError({ code: 'not_on_device' });
      return saved;
    },
  );
