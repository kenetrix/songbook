import type { Chord } from './theory';

export interface PianoKey {
  /** Semitones above the first C of the picture. */
  pitch: number;
  black: boolean;
  pressed: boolean;
}

const BLACK = new Set([1, 3, 6, 8, 10]);

/** Keys from C to B in whole octaves. */
export function keyboard(octaves: number, pressed: Set<number>): PianoKey[] {
  return Array.from({ length: octaves * 12 }, (_, pitch) => ({
    pitch,
    black: BLACK.has(pitch % 12),
    pressed: pressed.has(pitch),
  }));
}

/** Enough octaves to show a chord, with the notes of the chord pressed. */
export function pianoKeys(chord: Chord): PianoKey[] {
  // The root lies above a different bass note.
  const root = chord.root < chord.bass ? chord.root + 12 : chord.root;
  const pressed = new Set([chord.bass, ...chord.intervals.map((i) => root + i)]);
  return keyboard(Math.floor(Math.max(...pressed) / 12) + 1, pressed);
}
