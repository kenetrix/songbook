import { isPlayable } from './chords';
import type { Line } from './sheet';
import { pitchClass } from './theory';

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/** Keys that are written with flats, by the pitch class of their root. */
const MAJOR_WITH_FLATS = new Set([1, 3, 5, 8, 10]);
const MINOR_WITH_FLATS = new Set([0, 2, 3, 5, 7, 10]);

const ROOT = /^[A-G][#b♯♭]?/;
const BASS = /(?<=\/)[A-G][#b♯♭]?$/;
const MINOR = /^(?:m(?!aj)|-)/;

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const pitch = (note: string) => pitchClass(note.replace('♯', '#').replace('♭', 'b'));

/** Note names that suit a piece in the key of the given chord after moving it. */
function spellingFor(chord: string, semitones: number): string[] {
  const root = ROOT.exec(chord)?.[0];
  if (!root) return SHARPS;
  const target = mod12(pitch(root) + semitones);
  const minor = MINOR.test(chord.slice(root.length));
  return (minor ? MINOR_WITH_FLATS : MAJOR_WITH_FLATS).has(target) ? FLATS : SHARPS;
}

function move(chord: string, semitones: number, names: string[]): string {
  const moved = (note: string) => names[mod12(pitch(note) + semitones)]!;
  return chord.replace(BASS, moved).replace(ROOT, moved);
}

/** Moves a single chord. */
export const transposeChord = (chord: string, semitones: number): string =>
  mod12(semitones) === 0 ? chord : move(chord, semitones, spellingFor(chord, semitones));

/** Moves a key like "Am" or "F# major". Returns undefined if it is not understood. */
export function transposeKey(key: string, semitones: number): string | undefined {
  if (mod12(semitones) === 0) return key;
  if (!/^[A-G][#b♯♭]?\s*(?:m|min|minor|maj|major)?$/.test(key)) return undefined;
  const compact = key.replace(/\s+/g, '');
  return move(key, semitones, spellingFor(compact, semitones));
}

/**
 * Moves all chords of a sheet. The first chord decides between sharps and
 * flats, because most songs start in their key or close to it.
 */
export function transposeSheet(lines: Line[], semitones: number): Line[] {
  if (mod12(semitones) === 0) return lines;
  const first = lines
    .flatMap((line) => (line.type === 'lyrics' ? line.words.flat() : []))
    .find((piece) => isPlayable(piece.chord));
  if (!first) return lines;
  const names = spellingFor(first.chord, semitones);
  return lines.map((line) =>
    line.type !== 'lyrics'
      ? line
      : {
          ...line,
          words: line.words.map((word) =>
            word.map((piece) =>
              isPlayable(piece.chord) ? { ...piece, chord: move(piece.chord, semitones, names) } : piece,
            ),
          ),
        },
  );
}
