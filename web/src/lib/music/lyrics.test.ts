import { describe, expect, it } from 'vitest';
import type { BarNotes } from './detect';
import { lyricsSheet } from './lyrics';
import { parseSheet } from './sheet';
import { syllableStarts } from './syllables';

const C = [48, 52, 55];
const F = [53, 57, 60];
const G = [43, 47, 50];
const MELODY = 1;

/** One bar with a chord and melody notes at the given positions. */
const bar = (chord: number[], ...sung: number[]): BarNotes => ({
  section: '',
  notes: [
    ...chord.map((pitch) => ({ pitch, start: 0, duration: 1, track: 0, tied: false })),
    ...sung.map((start) => ({ pitch: 72, start, duration: 0.2, track: MELODY, tied: false })),
  ],
});

describe('syllableStarts', () => {
  it.each([
    ['The river runs', [0, 4, 6, 10]],
    ['I love apples', [0, 2, 7, 10]],
    ['Ich singe für dich', [0, 4, 7, 10, 14]],
  ])('splits "%s"', (line, starts) => expect(syllableStarts(line)).toEqual(starts));
});

describe('lyricsSheet', () => {
  const song = [
    bar(C), bar(G), // Intro
    bar(C, 0, 0.25, 0.5, 0.75), bar(F, 0), bar(G, 0, 0.25, 0.5, 0.75), bar(C, 0),
  ];

  it('puts the chords before the syllables on which they change', () => {
    expect(lyricsSheet(song, 'Slowly runs the river\nhome to the sea again', { melody: MELODY })).toBe(
      ['[Intro]', '[C]           [G]', '', '[C]Slowly runs the ri[F]ver', '[G]home to the sea a[C]gain'].join('\n'),
    );
  });

  it('keeps the intro apart from the lyrics', () => {
    const types = parseSheet(lyricsSheet(song, 'Slowly runs the river', { melody: MELODY }));
    expect(types[0]).toMatchObject({ type: 'section' });
    expect(types[1]).toMatchObject({ type: 'lyrics', hasText: false });
    expect(types[3]).toMatchObject({ type: 'lyrics', hasText: true, hasChords: true });
  });

  it('keeps headings and all lyrics, even if there are more than notes', () => {
    const text = lyricsSheet(song, 'Verse 1:\nSlowly runs the river\n\n[Chorus]\nhome to the sea again\nand one more\nand another', { melody: MELODY });
    const withoutChords = text.replace(/\[[A-G]\]/g, '');
    for (const line of ['[Verse 1]', 'Slowly runs the river', '[Chorus]', 'home to the sea again', 'and one more', 'and another']) {
      expect(withoutChords.split('\n')).toContain(line);
    }
  });

  it('does not stretch a few lines over a long song', () => {
    const phrase = [bar(C, 0, 0.25, 0.5, 0.75), bar(F, 0)];
    const long = [...Array(8)].flatMap(() => phrase);
    const lines = lyricsSheet(long, 'Slowly runs the river\nSlowly runs the river', { melody: MELODY }).split('\n');
    const found = lines.filter((line) => line.includes('Slowly')).map((line) => [...line.matchAll(/\[(.)\]/g)].map((m) => m[1]));
    expect(found.map((chords) => chords.slice(0, 2))).toEqual([['C', 'F'], ['C', 'F']]);
    // One more may follow after the end of the line.
    expect(Math.max(...found.map((chords) => chords.length))).toBeLessThanOrEqual(3);
  });

  it('uses the names of parts in the file', () => {
    const named = song.map((b, i) => ({ ...b, section: i === 2 ? 'Part one' : '' }));
    expect(lyricsSheet(named, 'Slowly runs the river\nhome to the sea again', { melody: MELODY })).toContain('[Part one]\n[C]Slowly');
  });

  it('spreads the chords evenly without a melody', () => {
    const bars = [C, F, G, C].map((chord) => bar(chord));
    expect(lyricsSheet(bars, 'la la la la\nlo lo lo lo')).toBe('[C]la la [F]la la\n[G]lo lo [C]lo lo');
  });

  it('keeps the chords of lyrics that already have some', () => {
    expect(lyricsSheet(song, 'Am    F\nHello there', { melody: MELODY })).toBe('[Am]Hello [F]there');
  });
});
