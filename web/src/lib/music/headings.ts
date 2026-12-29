// Decides where the parts of the lyrics begin and what they are called.
import { sectionNames, type BarNotes } from './detect';
import { findBlocks, nameVerses } from './structure';

/** All times are counted in bars from the start of the song. */
export interface TimedChord {
  time: number;
  name: string;
}

export interface TimedLine {
  text: string;
  /** Whether it comes after an empty line. */
  startsVerse: boolean;
  /** When it is sung, if that is known. */
  start?: number;
  end?: number;
}

interface Song {
  bars: BarNotes[];
  title: string;
  /** Moments at which the chord changes. Empty if the times of the lines are only estimated. */
  changes: TimedChord[];
}

/** Distance in bars at which a name still belongs to a block of lyrics. */
const NEAR = 1.5;
/** Share of the names that must be next to a block, or the lyrics are not in the right place. */
const MIN_NEAR = 0.6;

/**
 * Names from the file, by the line with which the part begins. Undefined if
 * they contradict the empty lines.
 */
function namesFromFile(lines: TimedLine[], names: Map<number, string>): Map<number, string> | undefined {
  const result = new Map<number, string>();
  const blocks = lines.flatMap(({ startsVerse, start }, i) => (startsVerse && start !== undefined ? [{ i, start }] : []));
  if (blocks.length > 1) {
    const [begin, end] = [blocks[0]!.start - NEAR, lines.findLast((line) => line.end !== undefined)!.end!];
    const sung = [...names].filter(([bar]) => bar >= begin && bar <= end);
    for (const [bar, name] of sung) {
      const nearest = blocks.reduce((best, block) => (Math.abs(block.start - bar) < Math.abs(best.start - bar) ? block : best));
      if (Math.abs(nearest.start - bar) <= NEAR) result.set(nearest.i, name);
    }
    return result.size && result.size >= MIN_NEAR * sung.length ? result : undefined;
  }
  const parts = [...names];
  parts.forEach(([bar, name], i) => {
    const next = parts[i + 1]?.[0] ?? Infinity;
    const first = lines.findIndex(({ start, end }) => {
      if (start === undefined || end === undefined) return false;
      const middle = (start + end) / 2; // It may begin with an upbeat before the part.
      return middle >= bar && middle < next;
    });
    if (first >= 0) result.set(first, name);
  });
  return result.size ? result : undefined;
}

/**
 * Returns the lines with which a part begins and their headings, which may be
 * empty. Names in the file are better than guessed ones, if they fit.
 */
export function headLines(lines: TimedLine[], { bars, title, changes }: Song): Map<number, string> {
  const found = namesFromFile(lines, sectionNames(bars));
  if (found) {
    const starts = lines.flatMap((line, i) => (line.startsVerse || found.has(i) ? [i] : []));
    return new Map(starts.map((i) => [i, found.get(i) ?? '']));
  }
  const starts = findBlocks(lines);
  const names = nameVerses(
    starts.map((from, n) => {
      const block = lines.slice(from, starts[n + 1]);
      const begin = block.find(({ start }) => start !== undefined)?.start;
      const end = block.findLast((line) => line.end !== undefined)?.end;
      const isKnown = begin !== undefined && end !== undefined;
      return {
        text: block.map(({ text }) => text).join('\n'),
        chords: isKnown ? changes.filter(({ time }) => time > begin - 0.05 && time < end).map(({ name }) => name) : [],
      };
    }),
    title,
  );
  return new Map(starts.map((start, n) => [start, names[n]!]));
}
