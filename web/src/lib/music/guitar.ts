import { parseChord, type Chord } from './theory';
import { guitarTunings, type Pitches } from './tuning';

/** Fret per string from the low E to the high e. 0 is open, null is not played. */
export type Fingering = (number | null)[];

/** Highest fret that a fingering may start at. */
const LAST_POSITION = 9;
/** Frets a hand covers without stretching. */
const REACH = 4;

/** The fingerings everybody learns first, for the standard tuning. They always come before computed ones. */
const COMMON = [
  'C x32010', 'D xx0232', 'E 022100', 'F 133211', 'G 320003', 'A x02220', 'B x24442', 'Bb x13331',
  'Cm x35543', 'Dm xx0231', 'Em 022000', 'Fm 133111', 'F#m 244222', 'Gm 355333', 'Am x02210', 'Bm x24432',
  'C7 x32310', 'D7 xx0212', 'E7 020100', 'F7 131211', 'F#7 242322', 'G7 320001', 'A7 x02020', 'B7 x21202',
  'Dm7 xx0211', 'Em7 022030', 'Am7 x02010', 'Bm7 x24232', 'F#m7 242222',
  'Cmaj7 x32000', 'Dmaj7 xx0222', 'Fmaj7 xx3210', 'Gmaj7 320002', 'Amaj7 x02120',
  'Dsus2 xx0230', 'Dsus4 xx0233', 'Asus2 x02200', 'Asus4 x02230', 'Esus4 022200', 'Cadd9 x32030', 'Gsus4 330013',
  'C9 x32333', 'D9 x54555', 'E9 020102', 'A9 x02423', 'B9 x21222',
  'G/B x20003', 'D/F# 200232', 'C/G 332010', 'C/E 032010', 'Am/G 302210',
].map((entry) => {
  const [name, frets] = entry.split(' ') as [string, string];
  return { name, frets: [...frets].map((f) => (f === 'x' ? null : Number(f))) as Fingering };
});

export const commonFingerings: readonly { name: string; frets: Fingering }[] = COMMON;

const pitchClasses = (chord: Chord) => new Set([...chord.intervals.map((i) => (chord.root + i) % 12), chord.bass]);

/** String range that one finger has to cover at the lowest fret, if it can. */
export function barre(frets: Fingering): { fret: number; from: number; to: number } | undefined {
  const pressed = frets.filter((f): f is number => f !== null && f > 0);
  const fret = Math.min(...pressed);
  const from = frets.indexOf(fret);
  const to = frets.lastIndexOf(fret);
  if (pressed.length < 4 || from === to) return undefined;
  return frets.slice(from, to).every((f) => f !== null && f > 0) ? { fret, from, to } : undefined;
}

function fingersNeeded(frets: Fingering): number {
  const pressed = frets.filter((f) => f !== null && f > 0).length;
  const bar = barre(frets);
  return bar ? 1 + frets.filter((f) => f !== null && f > bar.fret).length : pressed;
}

/** Lower is easier to play. */
function difficulty(frets: Fingering): number {
  const pressed = frets.filter((f): f is number => f !== null && f > 0);
  const span = pressed.length ? Math.max(...pressed) - Math.min(...pressed) : 0;
  const highest = Math.max(0, ...pressed);
  const muted = frets.filter((f) => f === null).length;
  const mutedHigh = frets.slice(-2).filter((f) => f === null).length; // disturbs strumming
  // A barre below the bass note bends the hand uncomfortably.
  const bar = barre(frets);
  const twisted = bar !== undefined && bar.from > frets.findIndex((f) => f !== null);
  return highest + 1.5 * span + 1.5 * fingersNeeded(frets) + 1.5 * muted + 2 * mutedHigh + (bar ? 1 : 0) + (twisted ? 4 : 0);
}

/** Computes playable fingerings within one position of the hand. */
function search(chord: Chord, position: number, tuning: Pitches): Fingering[] {
  const allowed = pitchClasses(chord);
  const fifth = (chord.root + 7) % 12;
  // Chords with many notes may leave out the fifth.
  const required = [...allowed].filter((pc) => allowed.size < 4 || pc !== fifth || pc === chord.bass);
  const options = tuning.map((open) => {
    const frets = position === 1 ? [0] : [];
    for (let f = position; f < position + REACH; f++) frets.push(f);
    return frets.filter((f) => allowed.has((open + f) % 12));
  });

  const found: Fingering[] = [];
  // No gaps between the strings, so strumming is easy. Only the two highest
  // strings may be left out.
  for (let bassString = 0; bassString <= 3; bassString++) {
    const extend = (frets: Fingering) => {
      const string = frets.length;
      if (string === tuning.length) {
        const sounding = new Set(frets.flatMap((f, s) => (f === null ? [] : [(tuning[s]! + f) % 12])));
        if (required.every((pc) => sounding.has(pc)) && fingersNeeded(frets) <= 4) found.push(frets);
        return;
      }
      if (string >= tuning.length - 2 && string > bassString + 2) {
        extend([...frets, ...Array<null>(tuning.length - string).fill(null)]);
      }
      for (const fret of options[string]!) {
        if (string === bassString && (tuning[string]! + fret) % 12 !== chord.bass) continue;
        extend([...frets, fret]);
      }
    };
    extend(Array<null>(bassString).fill(null));
  }
  return found;
}

/** The usual fingerings of a chord. They only work if all strings are moved by the same interval. */
function usualFingerings(chord: Chord, tuning: Pitches): Fingering[] {
  const { standard } = guitarTunings;
  const moved = tuning[0]! - standard[0]!;
  if (tuning.length !== standard.length || tuning.some((pitch, i) => pitch - standard[i]! !== moved)) return [];
  const below = (pitchClass: number) => (((pitchClass - moved) % 12) + 12) % 12;
  return COMMON.filter(({ name }) => {
    const shape = parseChord(name)!;
    return shape.root === below(chord.root) && shape.bass === below(chord.bass) && shape.intervals.join() === chord.intervals.join();
  }).map(({ frets }) => frets);
}

/** Up to `limit` ways to play a chord, the most usual one first. */
export function guitarFingerings(chord: Chord, tuning: Pitches = guitarTunings.standard, limit = 3): Fingering[] {
  const result = usualFingerings(chord, tuning);
  const candidates: Fingering[] = [];
  for (let position = 1; position <= LAST_POSITION; position++) {
    const best = search(chord, position, tuning).sort((a, b) => difficulty(a) - difficulty(b))[0];
    if (best) candidates.push(best);
  }
  candidates.sort((a, b) => difficulty(a) - difficulty(b));
  // Alternatives should be somewhere else on the neck, not almost the same.
  const place = (frets: Fingering) => Math.max(...frets.map((f) => f ?? 0));
  for (const candidate of candidates) {
    if (result.length >= limit) break;
    if (result.every((other) => Math.abs(place(other) - place(candidate)) >= 2)) result.push(candidate);
  }
  return result;
}
