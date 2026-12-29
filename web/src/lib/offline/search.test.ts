import { expect, test } from 'vitest';
import type { Arrangement, Song } from '../api/types';
import { filesOf, searchSongs, summarize, tagsOf } from './search';

const arrangement = (patch: Partial<Arrangement>): Arrangement => ({
  id: 1, name: '', instrument: 'guitar', kind: 'chords', content: '', key: '', tempo: 0, capo: 0, tuning: '', fileId: 0, track: 0, pages: [], ...patch,
});
const song = (id: number, title: string, artist: string, ...arrangements: Partial<Arrangement>[]): Song => ({
  id, title, artist, note: '', tags: id === 1 ? ['Übung', 'Klassik'] : ['Gospel'], favorite: true, status: 'published', reviewNote: '', createdAt: '', updatedAt: '',
  instruments: [arrangements[0]!.instrument ?? 'guitar'], arrangements: arrangements.map(arrangement), playSettings: {},
});
const songs = [
  song(1, 'Für Elise', 'Beethoven', { instrument: 'piano', kind: 'pages', pages: [7, 8], key: 'Am' }),
  song(2, 'Amazing Grace', 'John Newton', { key: 'G' }, { kind: 'score', fileId: 9 }, { kind: 'score', fileId: 9, track: 1 }),
];
const found = (query: string, instrument: '' | 'guitar' | 'piano' = '') => searchSongs(songs, { query, instrument }).map((s) => s.id);

test('finds the beginnings of words regardless of accents and order', () => {
  expect(found('')).toEqual([1, 2]);
  expect(found('fur')).toEqual([1]);
  expect(found('newt AMAZ')).toEqual([2]);
  expect(found('race')).toEqual([]);
  expect(found('elise newton')).toEqual([]);
});

test('filters by instrument', () => {
  expect(found('', 'piano')).toEqual([1]);
  expect(found('grace', 'piano')).toEqual([]);
});

test('filters by tag', () => {
  expect(searchSongs(songs, { tag: 'Gospel' }).map((s) => s.id)).toEqual([2]);
  expect(tagsOf(songs)).toEqual(['Gospel', 'Klassik', 'Übung']);
});

test('describes songs like the server', () => {
  expect(summarize(songs[1]!)).toEqual({ id: 2, title: 'Amazing Grace', artist: 'John Newton', favorite: true, key: 'G', instruments: ['guitar'] });
});

test('names every file once', () => {
  expect([...filesOf(songs)]).toEqual([7, 8, 9]);
});
