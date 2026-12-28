// Tunings of guitars. They are stored as the pitches of the open strings, so
// that every tuning a file contains can be kept, even without a name.

/** MIDI pitches of the open strings, the lowest first. */
export type Pitches = number[];

const STANDARD = [40, 45, 50, 55, 59, 64];

export const guitarTunings = {
  standard: STANDARD,
  dropD: [38, 45, 50, 55, 59, 64],
  halfStepDown: [39, 44, 49, 54, 58, 63],
  dropDb: [37, 44, 49, 54, 58, 63],
  wholeStepDown: [38, 43, 48, 53, 57, 62],
  dropC: [36, 43, 48, 53, 57, 62],
  dadgad: [38, 45, 50, 55, 57, 62],
  openD: [38, 45, 50, 54, 57, 62],
  openG: [38, 43, 50, 55, 59, 62],
} satisfies Record<string, Pitches>;
export type GuitarTuning = keyof typeof guitarTunings;

/** The usual tunings of all instruments with strings that a file may contain. */
const USUAL: Pitches[] = [STANDARD, [35, ...STANDARD], [28, 33, 38, 43], [23, 28, 33, 38, 43]];

const same = (a: Pitches, b: Pitches) => a.length === b.length && a.every((pitch, i) => pitch === b[i]);

/** The form in which a tuning is stored. Empty for the usual one. */
export const formatTuning = (pitches: Pitches) => (USUAL.some((usual) => same(usual, pitches)) ? '' : pitches.join(' '));

/** Reads a stored tuning of a guitar. */
export const parseTuning = (stored: string | undefined): Pitches => (stored ? stored.split(' ').map(Number) : STANDARD);

/** Name of a tuning, undefined if it has none. */
export function tuningName(pitches: Pitches): GuitarTuning | undefined {
  return (Object.keys(guitarTunings) as GuitarTuning[]).find((name) => same(guitarTunings[name], pitches));
}

const NOTES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/** Names of the open strings. Lowered strings are usually written with flats. */
export const stringNames = (pitches: Pitches) => pitches.map((pitch) => NOTES[pitch % 12]!);

/** The tuning in which most notes of the six-string guitars are played. */
export function mainTuning(tracks: { index: number; notes: number; tuning: Pitches }[], melody?: number): string {
  const notes = new Map<string, number>();
  for (const track of tracks) {
    // The melody of a singer is often written for a guitar that nobody plays.
    if (track.tuning.length !== STANDARD.length || track.index === melody) continue;
    const key = formatTuning(track.tuning);
    notes.set(key, (notes.get(key) ?? 0) + track.notes);
  }
  return [...notes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}
