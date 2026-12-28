import { expect, it } from 'vitest';
import { t } from '../i18n';
import { nameParts, nameVerses, type Verse } from './structure';

const { chorus, verse: verseName, bridge, part } = t.sections;
const VERSE = ['Am', 'C', 'D', 'F', 'Am', 'E'];
const CHORUS = ['F', 'G', 'C', 'C', 'F', 'G'];
const REFRAIN = 'sing it out loud and never stop';
const verse = (text: string, chords: string[] = []): Verse => ({ text, chords });

it('tells the repeated chorus from the verses', () => {
  const song = [verse('one little boat', VERSE), verse(REFRAIN, CHORUS), verse('two green hills', VERSE), verse(REFRAIN, CHORUS)];
  expect(nameVerses(song)).toEqual([`${verseName} 1`, chorus, `${verseName} 2`, chorus]);
});

it('does not need chords for that', () => {
  expect(nameVerses([verse('one little boat'), verse(REFRAIN), verse('two green hills'), verse(REFRAIN)])[1]).toBe(chorus);
});

it('does not take a verse that returns at the end for a chorus', () => {
  const song = [verse(REFRAIN, VERSE), verse('one little boat', VERSE), verse('two green hills', VERSE), verse(REFRAIN, VERSE)];
  expect(nameVerses(song)).toEqual([1, 2, 3, 4].map((n) => `${verseName} ${n}`));
});

it('finds a bridge with chords of its own', () => {
  const song = [
    verse('one little boat', VERSE), verse(REFRAIN, CHORUS), verse('two green hills', VERSE), verse(REFRAIN, CHORUS),
    verse('and all is different', ['Bb', 'Gm', 'Eb', 'Bb']), verse(REFRAIN, CHORUS),
  ];
  expect(nameVerses(song)[4]).toBe(bridge);
});

it('names parts without lyrics by their chords', () => {
  const bars = (chords: string[]) => [...chords, 'G', 'E'].map((chord) => [chord]);
  const a = bars(VERSE);
  const b = bars(CHORUS);
  expect([...nameParts([[], ...a, ...a, ...b, ...a])]).toEqual([[1, part('A')], [17, part('B')], [25, part('A')]]);
  expect(nameParts([...a, ...a]).size).toBe(0);
  const mixed = ['C', 'D', 'E', 'F', 'G'].flatMap((chord) => Array.from({ length: 8 }, () => [chord]));
  expect(nameParts(mixed).size).toBe(0);
});
