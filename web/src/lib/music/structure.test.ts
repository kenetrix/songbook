import { expect, it } from 'vitest';
import { t } from '../i18n';
import { findBlocks, nameParts, nameVerses, type Verse } from './structure';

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

/** Lyrics made up for these tests. Every string is a block. */
const LAMPS = 'light the lamps along the shore\nlight them till the morning\nnobody sleeps here anymore';
const FIRST = 'one little boat goes out to sea\nand carries all my letters\nacross the bay';
const SECOND = 'two green hills are watching me\nwhile summer gets much better\nday by day';
const THIRD = 'three old men sit by the door\nand talk about the weather\nand the rain';

const blocks = (...texts: string[]) => texts.flatMap((text) => text.split('\n').map((line, i) => ({ text: line, startsVerse: i === 0 })));
function namesOf(title: string, ...texts: string[]): string[] {
  const lines = blocks(...texts);
  const starts = findBlocks(lines);
  return nameVerses(starts.map((from, n) => verse(lines.slice(from, starts[n + 1]).map(({ text }) => text).join('\n'))), title);
}

it('finds a chorus that follows its verse without an empty line', () => {
  const expected = [`${verseName} 1`, chorus, `${verseName} 2`, chorus];
  expect(namesOf('', `${FIRST}\n${LAMPS}`, `${SECOND}\n${LAMPS}`)).toEqual(expected);
  expect(namesOf('', `${FIRST}\n${LAMPS}`, SECOND, LAMPS)).toEqual(expected);
  expect(namesOf('', [FIRST, LAMPS, SECOND, LAMPS].join('\n'))).toEqual(expected);
});

it('finds a chorus of which a line changes', () => {
  const changed = LAMPS.replace('nobody sleeps here anymore', 'and never close the door again');
  expect(namesOf('', FIRST, LAMPS, SECOND, changed)[3]).toBe(chorus);
});

it('keeps verses whole that begin alike', () => {
  const start = 'one little boat goes out to sea\nand carries all my letters\n';
  expect(findBlocks(blocks(`${start}far away\nto you my dear`, `${start}back again\nto me my love`))).toEqual([0, 4]);
});

it('tells a verse that is sung again from the chorus', () => {
  expect(namesOf('', FIRST, LAMPS, SECOND, LAMPS, FIRST, LAMPS)).toEqual([`${verseName} 1`, chorus, `${verseName} 2`, chorus, `${verseName} 3`, chorus]);
  expect(namesOf('Light the lamps', FIRST, LAMPS, SECOND, FIRST, LAMPS)[1]).toBe(chorus);
  expect(namesOf('Light the lamps', FIRST, LAMPS, SECOND, FIRST, LAMPS)[0]).toBe(`${verseName} 1`);
});

it('gives a chorus of two blocks a single heading', () => {
  expect(namesOf('', FIRST, LAMPS, THIRD, SECOND, LAMPS, THIRD)).toEqual([`${verseName} 1`, chorus, '', `${verseName} 2`, chorus, '']);
});

it('finds a chorus with new words by its title and chords', () => {
  const song = [verse('one little boat', VERSE), verse('oh summer rain so warm', CHORUS), verse('two green hills', VERSE), verse('summer rain goes by', CHORUS)];
  expect(nameVerses(song, 'Summer Rain')).toEqual([`${verseName} 1`, chorus, `${verseName} 2`, chorus]);
  expect(nameVerses(song)).not.toContain(chorus);
});
