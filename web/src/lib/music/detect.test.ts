import { expect, test } from 'vitest';
import { chordSheet, detectBar, type SoundingNote } from './detect';
import { parseSheet } from './sheet';

const notes = (pitches: number[], start = 0): SoundingNote[] =>
  pitches.map((pitch, i) => ({ pitch, start: start + i * 0.1, duration: 1, track: 0, tied: false }));

test('detects broken chords, sevenths and a change within the bar', () => {
  expect(detectBar(notes([47, 54, 59, 62]))).toEqual(['Bm']);
  expect(detectBar(notes([42, 54, 58, 61, 64]))).toEqual(['F#7']);
  expect(detectBar([...notes([48, 52, 55]), ...notes([50, 54, 57], 0.5)])).toEqual(['C', 'D']);
  expect(detectBar([])).toEqual([]);
});

test('writes lines that take lyrics below', () => {
  const bar = (section: string, ...pitches: number[]) => ({ section, notes: notes(pitches) });
  const text = chordSheet([bar('Verse', 48, 52, 55), bar('', 43, 47, 50), bar('A', 45, 48, 52)]);
  expect(text).toBe('[Strophe]\n[C]           [G]\n\n{comment: A}\n[Am]');
  expect(parseSheet(text).map((l) => l.type)).toEqual(['section', 'lyrics', 'empty', 'comment', 'lyrics']);
});
