import { describe, expect, it } from 'vitest';
import { addLyrics, hasOnlyChords, losesChords } from './addlyrics';
import { chordSheet, type BarNotes } from './detect';
import { lyricsSheet } from './lyrics';

const MELODY = 1;
const bar = (chord: number[], ...sung: number[]): BarNotes => ({
  section: '',
  notes: [
    ...chord.map((pitch) => ({ pitch, start: 0, duration: 1, track: 0, tied: false })),
    ...sung.map((start) => ({ pitch: 72, start, duration: 0.2, track: MELODY, tied: false })),
  ],
});
const C = [48, 52, 55];
const F = [53, 57, 60];
const G = [43, 47, 50];
const bars = [bar(C), bar(G), bar(C, 0, 0.25, 0.5, 0.75), bar(F, 0), bar(G, 0, 0.25, 0.5, 0.75), bar(C, 0)];
const source = { bars, melody: MELODY };
const lyrics = 'Slowly runs the river\nhome to the sea again';

describe('hasOnlyChords', () => {
  it.each([
    ['Am  F\n\nC  G', true], ['[Refrain]\nAm | F x2', true], ['', false], ['[Refrain]', false],
    ['Am\nla la', false], ['[Am]la la', false], ['la la', false], ['Am\ne|--0--2--|', false],
  ])('%j: %s', (content, expected) => expect(hasOnlyChords(content)).toBe(expected));
});

describe('addLyrics', () => {
  const sheet = chordSheet(bars, MELODY);

  it('gives the same result as adding the lyrics during the import', () => {
    expect(addLyrics(sheet, lyrics, source)).toBe(lyricsSheet(bars, lyrics, { melody: MELODY }));
    expect(addLyrics('', lyrics, source)).toBe(lyricsSheet(bars, lyrics, { melody: MELODY }));
  });

  it('keeps corrected chords', () => {
    const corrected = sheet.replace('F', 'Fmaj7');
    expect(losesChords(corrected, source)).toBe(false);
    expect(addLyrics(corrected, lyrics, source)).toContain('[C]Slowly runs the ri[Fmaj7]ver');
  });

  it('says when changed chords no longer fit the score', () => {
    expect(losesChords(`${sheet}\nAm`, source)).toBe(true);
    expect(losesChords('', source)).toBe(false);
  });

  it('spreads the chords without a score', () => {
    expect(addLyrics('[Teil A]\nAm F C G', 'la la la la\nlo lo lo lo')).toBe('[Am]la la [F]la la\n[C]lo lo [G]lo lo');
  });

  it('keeps the names of parts', () => {
    expect(addLyrics('[Refrain]\nAm F', 'la la la la')).toBe('[Refrain]\n[Am]la la [F]la la');
  });
});
