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

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\d'’]+/gu) ?? [];

function sameWords(a: string, b: string): boolean {
  const [first, second] = [new Set(wordsOf(a)), new Set(wordsOf(b))];
  const shared = [...first].filter((word) => second.has(word)).length;
  return shared > 0 && shared / (first.size + second.size - shared) >= 0.7;
}

/** Whether a block comes back. A few lines may have changed, or the last ones may be missing. */
function sameText(a: string, b: string): boolean {
  if (sameWords(a, b)) return true;
  const [short, long] = [a.split('\n'), b.split('\n')].sort((x, y) => x.length - y.length) as [string[], string[]];
  const found = short.filter((line) => long.some((other) => sameWords(line, other))).length;
  return found >= 2 && found / short.length >= 0.6 && short.length / long.length >= 0.5;
}

/** Fewer repeated words are a figure of speech and not a chorus. */
const CHORUS_WORDS = 8;

/**
 * Finds the lines with which a block begins. A chorus that follows its verse
 * without an empty line becomes a block of its own if it comes back.
 */
export function findBlocks(lines: { text: string; startsVerse: boolean }[]): number[] {
  const starts = new Set(lines.flatMap(({ startsVerse }, i) => (startsVerse || i === 0 ? [i] : [])));
  const given = [...starts];
  const blockOf = (line: number) => {
    const n = given.findLastIndex((start) => start <= line);
    return { from: given[n]!, to: given[n + 1] ?? lines.length };
  };
  const found: { length: number; at: number[] }[] = [];
  const same = (i: number, j: number) => sameWords(lines[i]!.text, lines[j]!.text);

  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const [first, second] = [blockOf(i), blockOf(j)];
      const continues = i > first.from && j > second.from && same(i - 1, j - 1);
      if (continues || !same(i, j)) continue;
      const most = Math.min(first.to - i, second.to - j, first.from === second.from ? j - i : Infinity);
      let length = 1;
      while (length < most && same(i + length, j + length)) length++;

      // Lines sung twice in a row are no reason to separate them.
      if (first.from === second.from && j - i - length < 2) continue;
      const isLong = [first, second].some(({ from, to }) => to - from >= 6);
      const words = lines.slice(i, i + length).flatMap(({ text }) => wordsOf(text)).length;
      if (length < (isLong ? 2 : 3) || words < CHORUS_WORDS) continue;
      // Verses that only begin alike stay whole.
      if (i - first.from < 2 && j - second.from < 2) continue;
      found.push({ length, at: [i, i + length, j, j + length] });
    }
  }
  // The longest repetition knows best where the chorus begins and ends.
  for (const { at } of found.sort((a, b) => b.length - a.length)) {
    for (const line of at) {
      if (line <= lines.length - 2 && ![...starts].some((start) => Math.abs(start - line) < 2)) starts.add(line);
    }
  }
  return [...starts].sort((a, b) => a - b);
}

/** Blocks that are the chorus because their words come back. */
function repeatedBlocks(verses: Verse[], title: string): Set<number> {
  const last = verses.length - 1;
  const kinds: number[][] = [];
  verses.forEach((verse, i) => {
    const kind = kinds.find((members) => members.some((j) => sameText(verse.text, verses[j]!.text)));
    if (kind) kind.push(i);
    else kinds.push([i]);
  });
  // Many songs only end with their first verse. That is no chorus, unless
  // nothing else comes back and its chords differ from the rest.
  const isFrame = (members: number[]) => members.length === 2 && members[0] === 0 && members[1] === last && last > 1;
  const candidates = kinds.filter((members) => members.length > 1);
  const hasOther = candidates.some((members) => !isFrame(members));
  const repeated = candidates.filter((members) => {
    if (!isFrame(members)) return true;
    if (hasOther) return false;
    const { chords } = verses[members[0]!]!;
    const others = verses.filter((_, j) => !members.includes(j));
    return chords.length > 0 && !others.some((other) => sameChords(chords, other.chords));
  });

  // A verse may be sung again as well, but not as often as the chorus.
  const rank = (members: number[]) => members.length + (members.some((i) => hasTitle(verses[i]!, title)) ? 0.5 : 0);
  const most = Math.max(0, ...repeated.map(rank));
  const main = repeated.filter((members) => rank(members) === most).flat();
  // What always follows the chorus is its second half.
  const attached = repeated.filter((members) => members.length === Math.floor(most) && members.every((i) => main.includes(i - 1)));
  return new Set([...main, ...attached.flat()]);
}

function hasTitle({ text }: Verse, title: string): boolean {
  const words = wordsOf(title).join(' ');
  return words !== '' && ` ${wordsOf(text).join(' ')} `.includes(` ${words} `);
}

/** Blocks with the title and chords of their own, for a chorus whose words change every time. */
function titledBlocks(verses: Verse[], title: string): Set<number> {
  const titled = verses.flatMap((verse, i) => (verse.chords.length && hasTitle(verse, title) ? [i] : []));
  const others = verses.filter((_, i) => !titled.includes(i));
  const chords = verses[titled[0] ?? 0]?.chords ?? [];
  const isChorus =
    titled.length > 1 && others.length > 1 &&
    titled.every((i) => sameChords(chords, verses[i]!.chords)) && !others.some((other) => sameChords(chords, other.chords));
  return new Set(isChorus ? titled : []);
}

/**
 * Names every block of lyrics. A chorus comes back with the same words. Verses
 * have new words, a bridge has its own chords as well. Blocks that belong to the
 * chorus before them get an empty name.
 */
export function nameVerses(verses: Verse[], title = ''): string[] {
  if (verses.length < 2) return verses.map(() => '');
  const repeated = repeatedBlocks(verses, title);
  const chorus = repeated.size ? repeated : titledBlocks(verses, title);
  const sharesLine = (a: Verse, b: Verse) => a.text.split('\n').some((line) => b.text.split('\n').some((other) => sameWords(line, other)));
  const bridges = verses.flatMap(
    ({ chords }, i) =>
      chorus.size > 0 && !chorus.has(i) && i > 1 && chords.length > 0 &&
      !verses.some((other, j) => j !== i && (sameChords(chords, other.chords) || sharesLine(verses[i]!, other)))
        ? [i]
        : [],
  );
  // With several of them the chords are not reliable enough to tell.
  const bridge = bridges.length === 1 ? bridges[0] : undefined;

  const count = verses.filter((_, i) => !chorus.has(i) && i !== bridge).length;
  let number = 0;
  return verses.map((_, i) => {
    if (chorus.has(i)) return chorus.has(i - 1) ? '' : t.sections.chorus;
    if (i === bridge) return t.sections.bridge;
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
