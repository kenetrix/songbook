import { describe, expect, it } from 'vitest';
import { barre, commonFingerings, guitarFingerings, type Fingering } from './guitar';
import { pianoKeys } from './piano';
import { parseChord } from './theory';
import { guitarTunings } from './tuning';

const chord = (name: string) => parseChord(name)!;
const show = (frets: Fingering | undefined) => frets?.map((f) => f ?? 'x').join('');

/** Pitch classes that sound, the lowest string first. */
const sounding = (frets: Fingering) => frets.flatMap((f, s) => (f === null ? [] : [(guitarTunings.standard[s]! + f) % 12]));

describe('parseChord', () => {
  it.each([
    ['Am', 'A C E'], ['Bb', 'Bb D F'], ['F#m7', 'F# A C# E'], ['G7', 'G B D F'], ['Ebmaj7', 'Eb G Bb D'],
    ['Cadd9', 'C E G D'], ['G/B', 'B G D'], ['D/C', 'C D F# A'], ['Bm7b5', 'B D F A'], ['C°7', 'C Eb Gb Bbb'],
    ['E7#9', 'E G# B D F##'], ['CM7', 'C E G B'], ['A-7', 'A C E G'], ['Dsus', 'D G A'], ['C+', 'C E G#'],
  ])('%s consists of %s', (name, notes) => expect(chord(name).notes.join(' ')).toBe(notes));

  it('does not guess unknown names', () => {
    expect(parseChord('N.C.')).toBeUndefined();
    expect(parseChord('C7b5#9')).toBeUndefined();
  });
});

describe('guitarFingerings', () => {
  it('knows only correct common fingerings', () => {
    for (const { name, frets } of commonFingerings) {
      const { root, intervals, bass } = chord(name);
      const allowed = new Set([bass, ...intervals.map((i) => (root + i) % 12)]);
      const notes = sounding(frets);
      expect(notes[0], name).toBe(bass);
      const missing = [...allowed].filter((pc) => !notes.includes(pc));
      expect(notes.every((pc) => allowed.has(pc)), name).toBe(true);
      // Only chords with four notes may lack one, and only the fifth.
      expect(missing, name).toEqual(missing.length && allowed.size > 3 ? [(root + 7) % 12] : []);
    }
  });

  it('finds playable fingerings for every root and quality', () => {
    const roots = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const qualities = ['', 'm', '6', 'm6', '7', 'maj7', 'm7', 'sus2', 'sus4', '7sus4', 'add9', '9', 'm9', 'dim', 'dim7', 'm7b5', 'aug'];
    for (const name of roots.flatMap((r) => qualities.map((q) => r + q))) {
      const { root, intervals, bass } = chord(name);
      const allowed = new Set(intervals.map((i) => (root + i) % 12));
      const fingerings = guitarFingerings(chord(name));
      expect(fingerings.length, name).toBeGreaterThan(0);
      for (const frets of fingerings) {
        expect(sounding(frets)[0], `${name} ${show(frets)}`).toBe(bass);
        expect(sounding(frets).every((pc) => allowed.has(pc)), `${name} ${show(frets)}`).toBe(true);
      }
    }
  });

  it('starts with the usual one and offers others', () => {
    expect(show(guitarFingerings(chord('C'))[0])).toBe('x32010');
    expect(guitarFingerings(chord('Bm')).length).toBeGreaterThan(1);
  });

  it('recognizes a barre', () => {
    expect(barre([1, 3, 3, 2, 1, 1])).toEqual({ fret: 1, from: 0, to: 5 });
    expect(barre([3, 2, 0, 0, 0, 3])).toBeUndefined();
  });
});

describe('pianoKeys', () => {
  const pressed = (name: string) => pianoKeys(chord(name)).filter((k) => k.pressed).map((k) => k.pitch);
  it('presses the notes above the bass', () => {
    expect(pressed('C')).toEqual([0, 4, 7]);
    expect(pressed('Am')).toEqual([9, 12, 16]);
    expect(pressed('C/G')).toEqual([7, 12, 16, 19]);
  });
});
