// Finds out what the tracks of a score are for, from their names and notes.
import type { Instrument } from '../api/types';
import type { BarNotes } from './detect';

const MELODY_NAME = /melod|vocal|voice|vox|sing|gesang|stimme/i;
const GUITAR_NAME = /guit|git\b|gitarre/i;
const PIANO_NAME = /piano|klavier|organ|orgel|keyb|keys\b/i;
const OTHER_NAME = /bass|solo|lead|riff|drum/i;

/** The name decides. Without a telling one the General MIDI program does. */
export function guessInstrument(name: string, program: number, isStringed: boolean): Instrument {
  if (!isStringed) return 'piano';
  if (GUITAR_NAME.test(name)) return 'guitar';
  const isKeyboard = program <= 5 || (program >= 16 && program <= 20); // Pianos and organs
  return PIANO_NAME.test(name) || isKeyboard ? 'piano' : 'guitar';
}

/** Whether a track could be sung: single notes in small steps, not too many, in the range of a voice. */
function isSingable(bars: BarNotes[], track: number): boolean {
  const notes = bars
    .flatMap((bar, index) => bar.notes.filter((n) => n.track === track && !n.tied).map((n) => ({ ...n, bar: index, time: index + n.start })))
    .sort((a, b) => a.time - b.time);
  const usedBars = new Set(notes.map((note) => note.bar)).size;
  if (notes.length < 16 || usedBars < bars.length / 4) return false;

  let single = 0;
  let steps = 0;
  let moves = 0;
  notes.forEach((note, i) => {
    const next = notes[i + 1];
    if (!next) return;
    const distance = next.time - note.time;
    if (distance > 0.01) single++;
    if (distance > 0.01 && distance < 2) {
      moves++;
      if (Math.abs(next.pitch - note.pitch) <= 4) steps++;
    }
  });
  const pitches = notes.map((note) => note.pitch).sort((a, b) => a - b);
  const at = (share: number) => pitches[Math.floor(share * (pitches.length - 1))]!;

  return (
    single / (notes.length - 1) >= 0.95 &&
    steps / Math.max(1, moves) >= 0.7 &&
    notes.length / usedBars <= 7 &&
    at(0.1) >= 45 && at(0.5) >= 52 && at(0.9) <= 84
  );
}

/** Index of the track that is sung, if there seems to be one. */
export function findMelody(tracks: { index: number; name: string }[], bars: BarNotes[]): number | undefined {
  const named = tracks.find((track) => MELODY_NAME.test(track.name));
  const isOther = (name: string) => [GUITAR_NAME, PIANO_NAME, OTHER_NAME].some((pattern) => pattern.test(name));
  return (named ?? tracks.find((track) => !isOther(track.name) && isSingable(bars, track.index)))?.index;
}

/** How a guitar track is played, which tells what it is good for. */
export type PlayingStyle = 'strummed' | 'picked' | 'lead' | 'bass';

export function playingStyle(bars: BarNotes[], track: number): PlayingStyle {
  const pitches: number[] = [];
  /** Number of notes that are played at the same time, for every stroke. */
  const strokes: number[] = [];
  for (const bar of bars) {
    const together = new Map<number, number>();
    for (const note of bar.notes) {
      if (note.track !== track || note.tied) continue;
      pitches.push(note.pitch);
      const moment = Math.round(note.start * 1000);
      together.set(moment, (together.get(moment) ?? 0) + 1);
    }
    strokes.push(...together.values());
  }
  pitches.sort((a, b) => a - b);
  const at = (share: number) => pitches[Math.floor(share * (pitches.length - 1))] ?? 0;
  if (at(0.5) < 45) return 'bass';
  const chordShare = strokes.filter((count) => count >= 3).length / Math.max(1, strokes.length);
  if (chordShare >= 0.6) return 'strummed';
  // An accompaniment needs chords now and then or the low strings, a solo has neither.
  return chordShare >= 0.2 || at(0.1) < 52 ? 'picked' : 'lead';
}

interface Candidate {
  index: number;
  instrument: Instrument;
  style?: PlayingStyle;
  usedBars: number;
}

/** The track that makes most sense to play alone: an accompaniment for as much of the song as possible. */
export function recommendTrack<T extends Candidate>(tracks: T[], melody?: number): T | undefined {
  const others = tracks.filter((track) => track.index !== melody);
  const guitars = others.filter((track) => track.instrument === 'guitar');
  const accompaniments = guitars.filter(({ style }) => style === 'picked' || style === 'strummed');
  const pool = [accompaniments, guitars, others, tracks].find((list) => list.length) ?? [];
  return pool.reduce<T | undefined>((best, track) => (!best || track.usedBars > best.usedBars ? track : best), undefined);
}

/** Whether a name says nothing, like "Track 1". */
export const isGenericName = (name: string) => /^(?:(?:track|spur|part|staff|instrument|untitled|unbenannt)\s*)?\d*$/i.test(name.trim());
