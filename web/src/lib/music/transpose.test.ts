import { describe, expect, it } from 'vitest';
import { parseSheet } from './sheet';
import { transposeChord, transposeKey, transposeSheet } from './transpose';

const chords = (source: string, semitones: number) =>
  transposeSheet(parseSheet(source), semitones)
    .flatMap((line) => (line.type === 'lyrics' ? line.words.flat() : []))
    .map((piece) => piece.chord)
    .filter(Boolean)
    .join(' ');

describe('transposeSheet', () => {
  it.each([
    ['Am C D F', 2, 'Bm D E G'],
    ['Am C D F', -2, 'Gm Bb C Eb'],
    ['C G Am F', 5, 'F C Dm Bb'],
    ['C G Am F', 4, 'E B C#m A'],
    ['G D/F# Em7 Cadd9', -1, 'F# C#/F D#m7 Badd9'],
    ['Bb F♯m7b5 E♭maj7', 2, 'C G#m7b5 Fmaj7'],
    ['Em Asus4 B7', 1, 'Fm Bbsus4 C7'],
  ])('moves %s by %i', (source, semitones, expected) => expect(chords(source, semitones)).toBe(expected));

  it('returns to the same chords after an octave', () => {
    expect(chords('Bb Eb F7', 12)).toBe('Bb Eb F7');
    expect(chords('Bb Eb F7', 0)).toBe('Bb Eb F7');
  });

  it('leaves everything but chords alone', () => {
    const source = '[Refrain]\nAm | N.C. x2\ne|--0--2--|\nA day in C';
    const [section, line, tab, text] = transposeSheet(parseSheet(source), 2);
    expect(section).toEqual({ type: 'section', label: 'Refrain' });
    expect(line).toMatchObject({ words: [[{ chord: 'Bm' }], [{ chord: '|' }], [{ chord: 'N.C.' }], [{ chord: 'x2' }]] });
    expect(tab).toMatchObject({ text: 'e|--0--2--|' });
    expect(text).toEqual(parseSheet('A day in C')[0]);
  });
});

describe('transposeKey', () => {
  it.each([['Am', 3, 'Cm'], ['F#', -1, 'F'], ['C minor', 2, 'D minor'], ['E', 1, 'F'], ['Dorisch', 0, 'Dorisch']])(
    'moves %s by %i to %s', (key, semitones, expected) => expect(transposeKey(key, semitones)).toBe(expected),
  );
  it('admits what it does not understand', () => expect(transposeKey('Dorisch', 1)).toBeUndefined());
});

it('moves a single chord', () => {
  expect(transposeChord('G', 2)).toBe('A');
  expect(transposeChord('Am7/G', 3)).toBe('Cm7/Bb');
  expect(transposeChord('F#m', 0)).toBe('F#m');
});
