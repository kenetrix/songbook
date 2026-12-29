// Changes lyrics with chords as a whole, so that every chord stays with its
// syllable when a line is broken or joined.
import { isChord, isChordLine, isTabLine } from './chords';
import { isPlainLyrics, parseDirective, parseInlineChords, parseSection, type Line } from './sheet';

export interface PlacedChord {
  name: string;
  /** Position in the text of the line. It may lie behind the end. */
  at: number;
}

export type Row =
  /** Without text it consists of chords only, whose positions then do not matter. */
  | { type: 'text'; text: string; chords: PlacedChord[]; /** As it was read, until it is changed. */ source?: string }
  /** Headings, tabs and empty lines, which stay as they are. */
  | { type: 'other'; source: string; line: Line | 'skip' };
export type TextRow = Extract<Row, { type: 'text' }>;

/** A word with everything up to the next one. */
export interface WordRange {
  start: number;
  /** Where the letters end. */
  end: number;
  /** Where the next word starts. */
  next: number;
}

const GAP = 2;

export function chordsOnly(names: string[]): TextRow {
  let at = 0;
  return {
    type: 'text',
    text: '',
    chords: names.map((name) => {
      const chord = { name, at };
      at += name.length + GAP;
      return chord;
    }),
  };
}

const columnsOf = (chordLine: string): PlacedChord[] => [...chordLine.matchAll(/\S+/g)].map((m) => ({ name: m[0], at: m.index }));

function parseInline(line: string): TextRow {
  let text = '';
  const chords: PlacedChord[] = [];
  for (const piece of parseInlineChords(line)) {
    if (piece.chord) chords.push({ name: piece.chord, at: text.length });
    text += piece.text;
  }
  return text.trim() ? { type: 'text', text: text.trimEnd(), chords } : chordsOnly(chords.map(({ name }) => name));
}

/** Reads the same text as parseSheet, but keeps where the chords are. */
export function parseRows(source: string): Row[] {
  const input = source.replaceAll('\t', '    ').split('\n').map((line) => line.trimEnd());
  const rows: Row[] = [];
  for (let i = 0; i < input.length; i++) {
    const line = input[i]!;
    const next = input[i + 1];
    if (line === '') rows.push({ type: 'other', source: line, line: { type: 'empty' } });
    else if (isTabLine(line)) rows.push({ type: 'other', source: line, line: { type: 'tab', text: line } });
    else if (isChordLine(line)) {
      if (next !== undefined && isPlainLyrics(next)) {
        rows.push({ type: 'text', text: next, chords: columnsOf(line), source: `${line}\n${next}` });
        i++;
      } else rows.push({ ...chordsOnly(line.trim().split(/\s+/)), source: line });
    } else {
      const special = parseDirective(line) ?? parseSection(line);
      rows.push(special ? { type: 'other', source: line, line: special } : { ...parseInline(line), source: line });
    }
  }
  return rows;
}

function writeAbove({ text, chords }: TextRow): string {
  let above = '';
  for (const { name, at } of chords) above = above.padEnd(above ? Math.max(at, above.length + 1) : at) + name;
  return text ? `${above}\n${text}` : above;
}

function writeInline({ text, chords }: TextRow): string {
  if (!text) return chords.map(({ name }) => `[${name}]`).join(' ');
  let line = '';
  let done = 0;
  const padded = text.padEnd(Math.max(0, ...chords.map(({ at }) => at)));
  for (const { name, at } of chords) {
    line += `${padded.slice(done, at)}[${name}]`;
    done = at;
  }
  return line + padded.slice(done);
}

function isSame(source: string, row: TextRow): boolean {
  const [read, ...more] = parseRows(source);
  return (
    !more.length && read?.type === 'text' && read.text === row.text && read.chords.length === row.chords.length &&
    read.chords.every(({ name, at }, i) => name === row.chords[i]!.name && (!row.text || at === row.chords[i]!.at))
  );
}

/**
 * Moves words apart where the chords need more room than the text below them.
 * Every chord stays with its word.
 */
function makeRoom(row: TextRow): TextRow {
  if (!row.text) return row;
  let text = row.text;
  /** How far the text has been moved so far. */
  let shift = 0;
  let free = 0;
  const chords: PlacedChord[] = [];
  for (const range of wordsOf(row)) {
    for (const { name, at } of chordsOf(row, range)) {
      const missing = free - (at + shift);
      if (missing > 0 && at === range.start && at > 0) {
        text = text.slice(0, at + shift) + ' '.repeat(missing) + text.slice(at + shift);
        shift += missing;
      }
      const column = Math.max(at + shift, free);
      chords.push({ name, at: column });
      free = column + name.length + 1;
    }
    // A chord held at the end of the word must not get above the next one.
    const missing = (chords.at(-1)?.at ?? -1) + 1 - (range.next + shift);
    if (missing > 0) {
      text = text.slice(0, range.next + shift) + ' '.repeat(missing) + text.slice(range.next + shift);
      shift += missing;
    }
  }
  return { type: 'text', text, chords };
}

/** Chords stand above the text, unless it could be taken for something else then. */
function writeRow(row: TextRow): string {
  if (row.source !== undefined) return row.source;
  if (!row.chords.length) return row.text;
  const spread = makeRoom(row);
  const above = writeAbove(spread);
  if (isSame(above, spread)) return above;
  const inline = writeInline(row);
  return isSame(inline, row) ? inline : above;
}

export function writeRows(rows: Row[]): string {
  return rows
    .map((row, i) => {
      if (row.type === 'other') return row.source;
      const next = rows[i + 1];
      // Otherwise these chords would be taken for those of the next line.
      if (!row.text && next?.type === 'text' && next.text && !next.chords.length) return writeInline(row);
      return writeRow(row);
    })
    .join('\n');
}

/** The words of a line. Chords alone count as a single word without letters. */
export function wordsOf({ text }: TextRow): WordRange[] {
  const words = [...text.matchAll(/\S+/g)];
  if (!words.length) return [{ start: 0, end: 0, next: Infinity }];
  return words.map((word, i) => ({
    start: i ? word.index : 0, // Whatever comes before the first word belongs to it.
    end: word.index + word[0].length,
    next: words[i + 1]?.index ?? Infinity,
  }));
}

export const chordsOf = ({ chords }: TextRow, { start, next }: WordRange) => chords.filter(({ at }) => at >= start && at < next);

const textRow = (rows: Row[], index: number): TextRow | undefined => {
  const row = rows[index];
  return row?.type === 'text' ? row : undefined;
};
const replaced = (rows: Row[], index: number, count: number, ...added: Row[]) => rows.toSpliced(index, count, ...added);
const moved = (chords: PlacedChord[], by: number) => chords.map(({ name, at }) => ({ name, at: Math.max(0, at + by) }));

/** Starts a new line with a word. */
export function breakBefore(rows: Row[], index: number, word: number): Row[] {
  const row = textRow(rows, index);
  const range = row && wordsOf(row)[word];
  if (!row || !range || word === 0) return rows;
  const { start } = range;
  return replaced(
    rows, index, 1,
    { type: 'text', text: row.text.slice(0, start).trimEnd(), chords: row.chords.filter(({ at }) => at < start) },
    { type: 'text', text: row.text.slice(start), chords: moved(row.chords.filter(({ at }) => at >= start), -start) },
  );
}

export const canJoinPrevious = (rows: Row[], index: number) => Boolean(textRow(rows, index)?.text && textRow(rows, index - 1)?.text);

/** Appends a line to the one before it. */
export function joinPrevious(rows: Row[], index: number): Row[] {
  if (!canJoinPrevious(rows, index)) return rows;
  const [first, second] = [textRow(rows, index - 1)!, textRow(rows, index)!];
  // A chord after the last word needs room, or it would end up above the next one.
  const room = Math.max(first.text.length, ...first.chords.map(({ at }) => at)) + 1;
  const text = second.text.trimStart();
  return replaced(rows, index - 1, 2, {
    type: 'text',
    text: first.text.padEnd(room) + text,
    chords: [...first.chords, ...moved(second.chords, text.length - second.text.length).map(({ name, at }) => ({ name, at: at + room }))],
  });
}

/** Where a further chord of a word goes. After the last word there is room to write them side by side. */
export const placeBehind = ({ end, next }: Pick<WordRange, 'end' | 'next'>, { name, at }: PlacedChord) =>
  next === Infinity ? Math.max(end, at + name.length + 1) : Math.max(end, at);

/** Exchanges a part of the text and moves the chords behind it. */
function replaceText(row: TextRow, start: number, end: number, text: string): TextRow {
  const by = text.length - (end - start);
  return {
    type: 'text',
    text: row.text.slice(0, start) + text + row.text.slice(end),
    chords: row.chords.map(({ name, at }) => ({ name, at: at >= end ? at + by : Math.min(at, start + Math.max(0, text.length - 1)) })),
  };
}

/** Makes one word of two, for syllables that were torn apart. */
export function joinNextWord(rows: Row[], index: number, word: number): Row[] {
  const row = textRow(rows, index);
  const range = row && wordsOf(row)[word];
  if (!row || !range || range.next === Infinity) return rows;
  const { end, next } = range;
  return replaced(rows, index, 1, {
    type: 'text',
    text: row.text.slice(0, end) + row.text.slice(next),
    chords: row.chords.map(({ name, at }) => ({ name, at: at >= next ? at - (next - end) : Math.min(at, end) })),
  });
}

/** Writes a word anew. Without text it disappears, but its chords stay. */
export function rewriteWord(rows: Row[], index: number, word: number, text: string): Row[] {
  const row = textRow(rows, index);
  const range = row?.text && wordsOf(row)[word];
  if (!row || !range) return rows;
  const start = range.start + (/^\s*/.exec(row.text.slice(range.start))?.[0].length ?? 0);
  const clean = text.trim().replace(/\s+/g, ' ');
  const changed = replaceText(row, start, clean ? range.end : Math.min(range.next, row.text.length), clean);
  if (!changed.text.trim()) {
    return replaced(rows, index, 1, ...(row.chords.length ? [chordsOnly(row.chords.map(({ name }) => name))] : []));
  }
  return replaced(rows, index, 1, { ...changed, text: changed.text.trimEnd() });
}

/** The chords in an input, or undefined if one of them is not a chord. */
export function readChords(input: string): string[] | undefined {
  const names = input.split(/[\s,]+/).filter(Boolean).map((name) => name[0]!.toUpperCase() + name.slice(1));
  return names.every(isChord) ? names : undefined;
}

/** Sets the chords of a word. Those that were there keep their place in it. */
export function setChords(rows: Row[], index: number, word: number, names: string[]): Row[] {
  const row = textRow(rows, index);
  const range = row && wordsOf(row)[word];
  if (!row || !range) return rows;
  if (!row.text) return replaced(rows, index, 1, ...(names.length ? [chordsOnly(names)] : []));
  const old = chordsOf(row, range);
  const first = range.start + (/^\s*/.exec(row.text.slice(range.start))?.[0].length ?? 0);
  // Further chords change while the word is held.
  const added: PlacedChord[] = [];
  for (const [i, name] of names.entries()) added.push({ name, at: old[i]?.at ?? (i ? placeBehind(range, added.at(-1)!) : first) });
  const others = row.chords.filter((chord) => !old.includes(chord));
  return replaced(rows, index, 1, {
    type: 'text',
    text: row.text,
    chords: [...others.filter(({ at }) => at < range.start), ...added, ...others.filter(({ at }) => at >= range.next)],
  });
}

/** Moves the chords of a word to the beginning of the word next to it. */
export function moveChords(rows: Row[], index: number, word: number, step: 1 | -1): Row[] {
  const row = textRow(rows, index);
  if (!row?.text) return rows;
  const words = wordsOf(row);
  const [from, to] = [words[word], words[word + step]];
  const chords = from && chordsOf(row, from);
  if (!to || !chords?.length) return rows;
  const names = chords.map(({ name }) => name);
  const there = chordsOf(row, to).map(({ name }) => name);
  const without = setChords(rows, index, word, []);
  return setChords(setChords(without, index, word + step, []), index, word + step, step > 0 ? [...names, ...there] : [...there, ...names]);
}
