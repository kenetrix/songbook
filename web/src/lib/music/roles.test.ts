import { expect, it } from 'vitest';
import type { BarNotes } from './detect';
import { findMelody, guessInstrument, isGenericName, playingStyle, recommendTrack, type PlayingStyle } from './roles';

const SUNG = [[60, 62, 64], [62, 60], [64, 65, 67], [65, 64, 62]];
const PICKED = [[45, 52, 57, 60, 64, 60, 57, 52], [48, 55, 60, 64, 67, 64, 60, 55]];
const BASS = [[33, 35, 36, 35], [36, 35, 33, 35]];

/** Sixteen bars in which every track repeats its pattern. */
const song = (...patterns: number[][][]): BarNotes[] =>
  Array.from({ length: 16 }, (_, bar) => ({
    section: '',
    notes: patterns.flatMap((pattern, track) => {
      const pitches = pattern[bar % pattern.length]!;
      const duration = 1 / pitches.length;
      return pitches.map((pitch, i) => ({ pitch, start: i * duration, duration, track, tied: false }));
    }),
  }));
const tracks = (...names: string[]) => names.map((name, index) => ({ index, name }));

it('recognizes the melody by its notes', () => {
  expect(findMelody(tracks('Track 1', 'Track 2', 'Track 3'), song(PICKED, BASS, SUNG))).toBe(2);
});

it('finds none in accompaniment and basses', () => {
  expect(findMelody(tracks('Track 1', 'Track 2'), song(PICKED, BASS))).toBeUndefined();
});

it('trusts telling names more than the notes', () => {
  expect(findMelody(tracks('Lead Guitar', 'Vocals'), song(SUNG, PICKED))).toBe(1);
  expect(findMelody(tracks('Lead Guitar'), song(SUNG))).toBeUndefined();
});

it.each([
  ['Rhythm Guitar', 0, true, 'guitar'],
  ['el. piano 1', 27, true, 'piano'],
  ['Track 1', 19, true, 'piano'],
  ['Track 1', 27, true, 'guitar'],
  ['Track 1', 27, false, 'piano'],
] as const)('assigns %s with program %i', (name, program, isStringed, expected) =>
  expect(guessInstrument(name, program, isStringed)).toBe(expected),
);

it('tells how a guitar is played', () => {
  const chords = song([[45, 48]]).map((bar) => ({
    ...bar,
    notes: bar.notes.flatMap((note) => [0, 7, 12].map((interval) => ({ ...note, pitch: note.pitch + interval }))),
  }));
  expect(playingStyle(chords, 0)).toBe('strummed');
  expect([PICKED, SUNG, BASS].map((pattern) => playingStyle(song(pattern), 0))).toEqual(['picked', 'lead', 'bass']);
});

it('takes high picking with some chords for an accompaniment', () => {
  const bars = song([[60, 64, 67, 64]]).map((bar) => ({
    ...bar,
    notes: [...bar.notes, ...[64, 67].map((pitch) => ({ ...bar.notes[0]!, pitch }))],
  }));
  expect(playingStyle(bars, 0)).toBe('picked');
});

it('recommends the accompaniment that covers most of the song', () => {
  const track = (index: number, style: PlayingStyle, usedBars: number) => ({ index, instrument: 'guitar' as const, style, usedBars });
  const all = [track(0, 'lead', 60), track(1, 'strummed', 40), track(2, 'picked', 56)];
  expect(recommendTrack(all)?.index).toBe(2);
  expect(recommendTrack(all, 2)?.index).toBe(1);
  expect(recommendTrack([all[0]!])?.index).toBe(0);
});

it('recognizes names without meaning', () => {
  expect(['Track 1', '', '3', 'Lead', 'Track of tears'].map(isGenericName)).toEqual([true, true, true, false, false]);
});
