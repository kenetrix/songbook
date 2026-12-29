// Guesses chords from the notes of a score. The result is a suggestion.
import { t } from '../i18n';
import { inlineChords } from './arrange';
import { isChord } from './chords';
import { nameParts } from './structure';

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const TEMPLATES: [string, number[]][] = [
  ['', [0, 4, 7]],
  ['m', [0, 3, 7]],
  ['7', [0, 4, 7, 10]],
  ['m7', [0, 3, 7, 10]],
];

export interface SoundingNote {
  /** MIDI pitch. */
  pitch: number;
  /** Position within the bar, from 0 to 1. */
  start: number;
  /** Length as a share of the bar. */
  duration: number;
  /** Track that plays the note. */
  track: number;
  /** Continues the note before instead of being played again. */
  tied: boolean;
}

export interface BarNotes {
  /** Name of the part that starts here, if any. */
  section: string;
  notes: SoundingNote[];
  /** Chord symbols that are written in the file. */
  chords?: { name: string; start: number }[];
}

/** Finds the chord that explains most of the sounding time. */
function bestChord(notes: SoundingNote[]): { name: string; fit: number } | undefined {
  const weights = Array<number>(12).fill(0);
  let total = 0;
  let lowest = Infinity;
  for (const { pitch, duration } of notes) {
    weights[pitch % 12]! += duration;
    total += duration;
    lowest = Math.min(lowest, pitch);
  }
  if (total === 0) return undefined;

  let best = { name: '', fit: 0, score: -Infinity };
  for (let root = 0; root < 12; root++) {
    for (const [suffix, intervals] of TEMPLATES) {
      const parts = intervals.map((i) => weights[(root + i) % 12]!);
      const fit = parts.reduce((sum, w) => sum + w, 0) / total;
      const missing = parts.filter((w) => w === 0).length;
      const score = fit - 0.12 * missing - (intervals.length > 3 ? 0.08 : 0) + (lowest % 12 === root ? 0.1 : 0);
      if (score > best.score) best = { name: NAMES[root]! + suffix, fit, score };
    }
  }
  return best;
}

/** Chords of one bar. Two if the halves are clearly different. */
export function detectBar(notes: SoundingNote[]): string[] {
  const whole = bestChord(notes);
  if (!whole) return [];
  if (whole.fit < 0.8) {
    const first = bestChord(notes.filter((n) => n.start < 0.5));
    const second = bestChord(notes.filter((n) => n.start >= 0.5));
    if (first && second && first.name !== second.name && first.fit > 0.9 && second.fit > 0.9) {
      return [first.name, second.name];
    }
  }
  return [whole.name];
}

/**
 * Chords of every bar. The melody is left out where possible, because its
 * passing notes do not belong to the chords. Chords written in the file are
 * better than detected ones. There, an empty bar means that the chord goes on.
 */
export function detectChords(bars: BarNotes[], melody?: number): string[][] {
  if (bars.some(({ chords }) => chords?.length)) return bars.map(({ chords = [] }) => chords.map(({ name }) => name));
  return bars.map(({ notes }) => {
    const accompaniment = notes.filter((note) => note.track !== melody);
    return detectBar(accompaniment.length ? accompaniment : notes);
  });
}

const BARS_PER_LINE = 4;
const BAR_WIDTH = 12;

/** Writes chords as lines of four bars each. Bars without chords at both ends are left out. */
export function chordRows(chords: string[][]): string[] {
  const first = chords.findIndex((bar) => bar.length > 0);
  if (first < 0) return [];
  const used = chords.slice(first, chords.findLastIndex((bar) => bar.length > 0) + 1);
  const rows: string[] = [];
  for (let i = 0; i < used.length; i += BARS_PER_LINE) {
    const row = used.slice(i, i + BARS_PER_LINE).map((bar) => `${bar.join('  ')} `.padEnd(BAR_WIDTH));
    if (row.some((bar) => bar.trim())) rows.push(row.join('').trimEnd());
  }
  return rows;
}

/** How files name the usual parts. */
const PART_NAMES: [RegExp, (number: string) => string][] = [
  [/^(?:verse?|strophe)$/i, (number) => `${t.sections.verse} ${number}`.trim()],
  [/^(?:chorus|refrain)$/i, () => t.sections.chorus],
  [/^pre-? ?chorus$/i, () => t.sections.preChorus],
  [/^(?:interlude|zwischenspiel)$/i, () => t.sections.interlude],
  [/^(?:outro|end|ending|coda)$/i, () => t.sections.outro],
];

function partName(section: string): string {
  const [, word, number] = /^(.*?)\s*#?(\d*)\s*:?$/.exec(section.trim())!;
  return PART_NAMES.find(([pattern]) => pattern.test(word!))?.[1](number!) ?? section;
}

/** Names of parts that are written in the file, by the bar where they begin. */
export function sectionNames(bars: BarNotes[]): Map<number, string> {
  return new Map(bars.flatMap(({ section }, i): [number, string][] => (section ? [[i, partName(section)]] : [])));
}

/** A heading as it is read by the sheet. A part called "A" would otherwise be taken for a chord. */
export const heading = (name: string) => (isChord(name) ? `{comment: ${name}}` : `[${name}]`);

/**
 * Writes the chords as lines to which the lyrics can be added below.
 * Returns an empty text if there is nothing to detect.
 */
export function chordSheet(bars: BarNotes[], melody?: number): string {
  const chords = detectChords(bars, melody);
  const names = sectionNames(bars);
  const sections = names.size ? names : nameParts(chords);
  const lines: string[] = [];
  let start = 0;
  bars.forEach((_, i) => {
    const section = sections.get(i);
    if (section) {
      lines.push(heading(section));
      start = i;
    }
    const isLast = i === bars.length - 1 || sections.has(i + 1);
    if (isLast) lines.push(...chordRows(chords.slice(start, i + 1)).flatMap((row) => [row, '']));
  });
  return chords.some((bar) => bar.length) ? inlineChords(lines.join('\n').trimEnd()) : '';
}
