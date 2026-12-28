// Finds the pitch of a single tone and how far it is from where it should be.
import { guitarTunings } from './tuning';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** Frequency of the A above middle C, MIDI pitch 69. */
const CONCERT_PITCH = 440;

/** Name of a MIDI pitch without its octave. */
export const pitchName = (pitch: number) => NOTE_NAMES[((pitch % 12) + 12) % 12]!;

export const frequencyOf = (pitch: number) => CONCERT_PITCH * 2 ** ((pitch - 69) / 12);

/** Hundredths of a semitone from the pitch to the frequency, negative if it is too low. */
export const centsFrom = (pitch: number, frequency: number) => 1200 * Math.log2(frequency / frequencyOf(pitch));

/** Pitch closest to the frequency. Only the given ones count, unless there are none. */
export function nearestPitch(frequency: number, choices: number[] = []): number {
  if (!choices.length) return Math.round(69 + 12 * Math.log2(frequency / CONCERT_PITCH));
  return choices.reduce((best, pitch) =>
    Math.abs(centsFrom(pitch, frequency)) < Math.abs(centsFrom(best, frequency)) ? pitch : best,
  );
}

/** Pitches of the open strings, the lowest first. */
export const tunings = {
  standard: guitarTunings.standard,
  halfStepDown: guitarTunings.halfStepDown,
  dropD: guitarTunings.dropD,
  bass: [28, 33, 38, 43],
  bassFiveStrings: [23, 28, 33, 38, 43],
  bassDropD: [26, 33, 38, 43],
  /** Any note. */
  chromatic: [],
} satisfies Record<string, number[]>;
export type Tuning = keyof typeof tunings;

export const tunableInstruments = ['guitar', 'bass', 'piano'] as const;
export type TunableInstrument = (typeof tunableInstruments)[number];

/** Frequencies in Hz to look for. */
export interface PitchRange {
  lowest: number;
  highest: number;
}

interface TunerProfile {
  /** The first one is the usual one. */
  tunings: Tuning[];
  range: PitchRange;
  /** Length of a reading, a power of two. Low tones need more. */
  samples: number;
}

export const tunerProfiles: Record<TunableInstrument, TunerProfile> = {
  guitar: { tunings: ['standard', 'halfStepDown', 'dropD', 'chromatic'], range: { lowest: 55, highest: 1400 }, samples: 8192 },
  bass: { tunings: ['bass', 'bassFiveStrings', 'bassDropD', 'chromatic'], range: { lowest: 27, highest: 700 }, samples: 8192 },
  piano: { tunings: ['chromatic'], range: { lowest: 26, highest: 4400 }, samples: 8192 },
};

/** Quieter input is taken for silence. An electric guitar without an amplifier is hardly louder. */
const SILENCE = 0.0002;
/** How much two periods of a clear tone may differ, 0 means they are the same. */
const CLEAR = 0.15;
/** The same for a quiet tone with noise around it. */
const NOISY = 0.4;
/** How much worse than the best shift a shorter one may be, so that the tone is not taken for a lower one. */
const TOLERANCE = 0.1;

/**
 * Frequency of the tone in the samples, or undefined for silence and noise.
 * This is the YIN algorithm: it looks for the shortest shift at which the
 * signal resembles itself, which works even if the overtones are louder.
 */
export function detectPitch(samples: Float32Array, sampleRate: number, { lowest, highest }: PitchRange): number | undefined {
  const energy = samples.reduce((sum, value) => sum + value * value, 0);
  if (Math.sqrt(energy / samples.length) < SILENCE) return undefined;

  const window = samples.length >> 1;
  const shortest = Math.floor(sampleRate / highest);
  const longest = Math.min(window - 1, Math.ceil(sampleRate / lowest));

  // Difference for every shift, divided by the average so far.
  const differences = new Float32Array(longest + 2).fill(1);
  let sum = 0;
  for (let shift = 1; shift <= longest + 1; shift++) {
    let difference = 0;
    for (let i = 0; i < window; i++) {
      const delta = samples[i]! - samples[i + shift]!;
      difference += delta * delta;
    }
    sum += difference;
    differences[shift] = sum > 0 ? (difference * shift) / sum : 1;
  }

  const best = differences.subarray(shortest, longest + 1).reduce((a, b) => Math.min(a, b));
  if (best >= NOISY) return undefined;
  const limit = Math.max(CLEAR, best + TOLERANCE);
  for (let shift = shortest; shift <= longest; shift++) {
    if (differences[shift]! >= limit) continue;
    while (shift < longest && differences[shift + 1]! < differences[shift]!) shift++;
    // The real minimum lies between the samples, on a parabola through three of them.
    const [before, here, after] = [differences[shift - 1]!, differences[shift]!, differences[shift + 1]!];
    const curve = before - 2 * here + after;
    return sampleRate / (shift + (curve > 0 ? (before - after) / (2 * curve) : 0));
  }
  return undefined;
}

/** The middle value, which ignores single wrong readings. */
export function median(values: number[]): number {
  return values.toSorted((a, b) => a - b)[values.length >> 1]!;
}
