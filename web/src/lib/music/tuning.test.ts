import { describe, expect, it } from 'vitest';
import { guitarFingerings, type Fingering } from './guitar';
import { parseChord } from './theory';
import { formatTuning, guitarTunings, mainTuning, parseTuning, stringNames, tuningName } from './tuning';

const { standard, dropD, halfStepDown } = guitarTunings;
const best = (name: string, tuning: number[]) => guitarFingerings(parseChord(name)!, tuning)[0]!.map((f) => f ?? 'x').join('');

describe('tunings', () => {
  it('are stored as pitches, the usual ones as nothing', () => {
    expect(formatTuning(standard)).toBe('');
    expect(formatTuning([28, 33, 38, 43])).toBe('');
    expect(formatTuning(dropD)).toBe('38 45 50 55 59 64');
    for (const tuning of Object.values(guitarTunings)) expect(parseTuning(formatTuning(tuning))).toEqual(tuning);
    expect(parseTuning(undefined)).toEqual(standard);
  });
  it('have names', () => {
    expect(tuningName(dropD)).toBe('dropD');
    expect(tuningName([38, 45, 50, 55, 59, 63])).toBeUndefined();
    expect(stringNames(halfStepDown).join(' ')).toBe('Eb Ab Db Gb Bb Eb');
  });
  it('come from the guitars and not from the bass or the singer', () => {
    const tracks = [
      { index: 0, notes: 900, tuning: standard },
      { index: 1, notes: 500, tuning: dropD },
      { index: 2, notes: 100, tuning: standard },
      { index: 3, notes: 999, tuning: [28, 33, 38, 43] },
    ];
    expect(mainTuning(tracks, 0)).toBe(formatTuning(dropD));
    expect(mainTuning(tracks)).toBe('');
    expect(mainTuning([])).toBe('');
  });
});

describe('fingerings in other tunings', () => {
  it('use the low string of drop D', () => {
    expect(best('D', dropD)).toBe('000232');
    expect(best('D5', dropD).startsWith('000')).toBe(true);
    expect(best('E', dropD)).not.toBe('022100');
  });
  it('keep the usual shapes if all strings are lower', () => {
    expect(best('Eb', halfStepDown)).toBe('022100');
    expect(best('Abm', halfStepDown)).toBe('x02210');
  });
  it('sound right in every tuning', () => {
    const roots = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    for (const [name, tuning] of Object.entries(guitarTunings)) {
      for (const chordName of roots.flatMap((root) => ['', 'm', '5', '7', 'm7', 'maj7', 'sus2', 'sus4'].map((q) => root + q))) {
        const chord = parseChord(chordName)!;
        const allowed = new Set(chord.intervals.map((i) => (chord.root + i) % 12));
        const fingerings: Fingering[] = guitarFingerings(chord, tuning);
        for (const frets of fingerings) {
          const notes = frets.flatMap((f, s) => (f === null ? [] : [(tuning[s]! + f) % 12]));
          expect(notes[0], `${name} ${chordName}`).toBe(chord.bass);
          expect(notes.every((note) => allowed.has(note)), `${name} ${chordName}`).toBe(true);
        }
      }
    }
  });
});
