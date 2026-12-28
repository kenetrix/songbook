// What a chord name means: its notes, independent of any instrument.

const NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;
type Letter = keyof typeof NATURAL;
const LETTERS = 'CDEFGAB';

/** Semitones above the root for every supported chord quality. */
const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '5': [0, 7],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  mmaj7: [0, 3, 7, 11],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '7sus4': [0, 5, 7, 10],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  '9': [0, 4, 7, 10, 14],
  m9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  '7b9': [0, 4, 7, 10, 13],
  '7#9': [0, 4, 7, 10, 15],
  '13': [0, 4, 7, 10, 21],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  aug: [0, 4, 8],
  aug7: [0, 4, 8, 10],
};

/** Other spellings of the qualities above, after normalizing. */
const ALIASES: Record<string, string> = {
  maj: '', sus: 'sus4', '7sus': '7sus4', '2': 'sus2', '4': 'sus4', add2: 'add9', madd2: 'madd9',
  '+': 'aug', '+7': 'aug7', '7#5': 'aug7', '°': 'dim', '°7': 'dim7', ø: 'm7b5', ø7: 'm7b5',
};

export interface Chord {
  /** Name as written, e.g. "F#m7/E". */
  name: string;
  /** Pitch class from 0 (C) to 11 (B). */
  root: number;
  /** Semitones above the root, extensions above 12. */
  intervals: number[];
  /** Pitch class of the lowest note, usually the root. */
  bass: number;
  /** Names of the notes, lowest first. */
  notes: string[];
}

/** Pitch class of a note name, from 0 (C) to 11 (B). */
export function pitchClass(note: string): number {
  const natural = NATURAL[note[0] as Letter];
  return (natural + (note[1] === '#' ? 1 : note[1] === 'b' ? 11 : 0)) % 12;
}

/** Position of an interval in the scale, which decides the letter of the note. */
function degree(interval: number, intervals: number[]): number {
  if (interval > 12) return interval === 21 ? 5 : 1; // thirteenth or a kind of ninth
  if (interval === 9 && intervals.includes(6)) return 6; // the diminished seventh
  return [0, 1, 1, 2, 2, 3, 4, 4, 4, 5, 6, 6][interval]!;
}

function noteName(root: string, interval: number, intervals: number[]): string {
  const letter = LETTERS[(LETTERS.indexOf(root[0]!) + degree(interval, intervals)) % 7] as Letter;
  const target = pitchClass(root) + interval;
  const shift = ((target - NATURAL[letter] + 18) % 12) - 6;
  return letter + (shift < 0 ? 'b' : '#').repeat(Math.abs(shift));
}

/** Explains a chord name. Returns undefined if its quality is not supported. */
export function parseChord(name: string): Chord | undefined {
  const clean = name.replaceAll('♯', '#').replaceAll('♭', 'b').replace(/[(),]/g, '');
  const match = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(clean);
  if (!match) return undefined;
  const root = match[1]!;
  const quality = match[2]!
    .replace(/Δ7?|^M(?=7|9)/, (m) => (m === 'M' ? 'maj' : 'maj7'))
    .replace(/^M$/, 'maj')
    .replace(/^(?:min|-)/, 'm')
    .replace(/^mM/, 'mmaj');
  const intervals = QUALITIES[ALIASES[quality] ?? quality];
  if (!intervals) return undefined;
  const bassNote = match[3] ?? root;
  const bass = pitchClass(bassNote);
  const notes = intervals.map((interval) => ({ name: noteName(root, interval, intervals), pc: (pitchClass(root) + interval) % 12 }));
  return {
    name,
    root: pitchClass(root),
    intervals,
    bass,
    notes: [bassNote, ...notes.filter((note) => note.pc !== bass).map((note) => note.name)],
  };
}
