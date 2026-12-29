import { expect, test } from 'vitest';
import { playableVersionsOf, versionsOf, type Version } from './labels';

const chords = { name: '', instrument: 'guitar', kind: 'chords', track: 0, content: '[Am]Hello [G]world' } as const;
const track = { ...chords, kind: 'score', content: '' } as const;
const types = (versions: Version[]) => versions.map(({ type }) => type);

test('there is one version of each type', () => {
  const versions = versionsOf([
    { ...track, name: 'Rhythmus', track: 1 },
    { ...track, instrument: 'piano', track: 2 },
    chords,
    { ...track, track: 3 },
    { ...chords, kind: 'tab', name: 'Rhythmus' },
    { ...chords, kind: 'pages' },
  ]);
  expect(types(versions)).toEqual(['chords', 'tab', 'notes', 'pages']);
  expect(versions[1]!.tracks).toEqual([
    { index: 0, label: 'Rhythmus 1' },
    { index: 3, label: 'Spur 4' },
    { index: 4, label: 'Rhythmus 2' },
  ]);
});

test('chords with lyrics can be read as lyrics alone', () => {
  const playable = (content: string) => types(playableVersionsOf([{ ...chords, content }]));
  expect(playable('[Am]Hello [G]world')).toEqual(['lyrics', 'chords']);
  expect(playable('Hello world')).toEqual(['lyrics']);
  expect(playable('[Intro]\nAm G C')).toEqual(['chords']);
  expect(playable('')).toEqual(['chords']);
});

test('a separate text replaces the lyrics of the chords', () => {
  const versions = playableVersionsOf([chords, { ...chords, kind: 'lyrics', content: 'Hello' }]);
  expect(versions.map(({ type, tracks }) => [type, tracks[0]!.index])).toEqual([['lyrics', 1], ['chords', 0]]);
  // Chords that are still missing do not make the version disappear.
  expect(types(playableVersionsOf([{ ...chords, content: 'Hello' }, { ...chords, kind: 'lyrics' }]))).toEqual(['lyrics', 'chords']);
});

test('variants of the chords are told apart', () => {
  const [lyrics, both] = playableVersionsOf([{ ...chords, name: 'Einfach' }, { ...chords, content: 'Am G' }, chords]);
  expect(lyrics!.tracks.map(({ index }) => index)).toEqual([0, 2]);
  expect(both!.tracks.map(({ label }) => label)).toEqual(['Einfach', 'Gitarre 1', 'Gitarre 2']);
});
