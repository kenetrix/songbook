import { expect, test } from 'vitest';
import { arrangementLabels, versionsOf } from './labels';

const chords = { name: '', instrument: 'guitar', kind: 'chords', fileId: 0, track: 0 } as const;
const tab = { ...chords, kind: 'score', fileId: 7 } as const;

test('numbers only equal labels', () => {
  expect(arrangementLabels([chords, { ...chords, name: 'Solo' }, chords])).toEqual(['Gitarre 1', 'Solo', 'Gitarre 2']);
  expect(arrangementLabels([chords, { ...chords, kind: 'tab' }])).toEqual(['Gitarre', 'Tab']);
  expect(arrangementLabels([tab, { ...tab, name: 'Solo' }, { ...tab, name: 'Tab' }])).toEqual(['Tab 1', 'Tab: Solo', 'Tab 2']);
});

test('the guitar tracks of a file are one version', () => {
  const versions = versionsOf([
    { ...chords, name: 'Akkorde' },
    { ...tab, name: 'Rhythmus', track: 1 },
    { ...tab, name: 'Klavier', instrument: 'piano', track: 2 },
    { ...tab, track: 3 },
    { ...tab, name: 'Rhythmus', track: 4 },
  ]);
  expect(versions.map(({ label }) => label)).toEqual(['Akkorde', 'Tab', 'Klavier']);
  expect(versions[1]!.tracks).toEqual([
    { index: 1, label: 'Rhythmus 1' },
    { index: 3, label: 'Spur 4' },
    { index: 4, label: 'Rhythmus 2' },
  ]);
});

test('several files are told apart', () => {
  expect(versionsOf([tab, { ...tab, fileId: 8 }]).map(({ label }) => label)).toEqual(['Tab 1', 'Tab 2']);
  expect(versionsOf([{ ...tab, name: 'Solo' }]).map(({ label }) => label)).toEqual(['Tab']);
});
