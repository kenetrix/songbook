// Guesses the parts of a song from what repeats. The result is a suggestion.
import { t } from '../i18n';

/** A block of lyrics between blank lines. */
export interface Verse {
  text: string;
  /** Chords in the order they are played, or empty if that is not known. */
  chords: string[];
}

/** Ignores sevenths, which often come and go between repetitions. */
const triad = (chord: string) => chord.replace(/7$/, '');

function commonLength(a: string[], b: string[]): number {
  let row = Array<number>(b.length + 1).fill(0);
  for (const x of a) {
    const next = [0];
    b.forEach((y, j) => next.push(x === y ? row[j]! + 1 : Math.max(row[j + 1]!, next[j]!)));
    row = next;
  }
  return row[b.length]!;
}

function sameChords(a: string[], b: string[]): boolean {
  const longest = Math.max(a.length, b.length);
  return longest > 0 && commonLength(a.map(triad), b.map(triad)) / longest >= 0.75;
}

function sameText(a: string, b: string): boolean {
  const words = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\d'’]+/gu) ?? []);
  const [first, second] = [words(a), words(b)];
  const shared = [...first].filter((word) => second.has(word)).length;
  return shared > 0 && shared / (first.size + second.size - shared) >= 0.7;
}

/**
 * Names every block of lyrics. A chorus comes back with the same words. Verses
 * have new words, a bridge has its own chords as well.
 */
export function nameVerses(verses: Verse[]): string[] {
  if (verses.length < 2) return verses.map(() => '');
  const last = verses.length - 1;

  const isChorus = verses.map((verse, i) => {
    const repeats = verses.flatMap((other, j) => (sameText(verse.text, other.text) ? [j] : []));
    if (repeats.length < 2) return false;
    // Many songs only end with their first verse. That is no chorus,
    // unless its chords differ from the rest.
    const isFrame = repeats.length === 2 && repeats[0] === 0 && repeats[1] === last && last > 1;
    const others = verses.filter((_, j) => !repeats.includes(j));
    return !isFrame || (verse.chords.length > 0 && !others.some((other) => sameChords(verse.chords, other.chords)));
  });
  const hasChorus = isChorus.includes(true);
  const isBridge = verses.map(
    ({ chords }, i) =>
      hasChorus && !isChorus[i] && i > 1 && chords.length > 0 &&
      !verses.some((other, j) => j !== i && sameChords(chords, other.chords)),
  );

  const count = verses.filter((_, i) => !isChorus[i] && !isBridge[i]).length;
  let number = 0;
  return verses.map((_, i) => {
    if (isChorus[i]) return t.sections.chorus;
    if (isBridge[i]) return t.sections.bridge;
    number++;
    return count > 1 ? `${t.sections.verse} ${number}` : t.sections.verse;
  });
}

const PART_LENGTH = 8;
/** With more kinds of parts the bars have been cut in the wrong places. */
const MOST_KINDS = 4;

/**
 * Finds parts with different chords, in steps of eight bars. Without lyrics it
 * is unknown which one is the chorus, so they are called A, B and so on.
 * Returns the names by the bar where the part begins.
 */
export function nameParts(chords: string[][]): Map<number, string> {
  const names = new Map<number, string>();
  const kinds: string[][] = [];
  let previous = -1;
  const first = chords.findIndex((bar) => bar.length > 0);
  if (first < 0) return names;
  for (let start = first; start < chords.length; start += PART_LENGTH) {
    const part = chords.slice(start, start + PART_LENGTH).flat();
    // A short rest at the end belongs to the part before.
    if (chords.length - start < PART_LENGTH / 2 || part.length === 0) break;
    let kind = kinds.findIndex((other) => sameChords(part, other));
    if (kind < 0) kind = kinds.push(part) - 1;
    if (kind !== previous) names.set(start, t.sections.part(String.fromCharCode(65 + (kind % 26))));
    previous = kind;
  }
  return kinds.length > 1 && kinds.length <= MOST_KINDS ? names : new Map();
}
