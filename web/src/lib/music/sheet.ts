import { t } from '../i18n';
import { isChord, isChordLine, isTabLine } from './chords';

/** A piece of text with an optional chord above its beginning. */
export interface Piece {
  chord: string;
  text: string;
}
/** Pieces between which the line must not break. */
export type Word = Piece[];

export type Line =
  | { type: 'lyrics'; words: Word[]; hasChords: boolean; hasText: boolean }
  | { type: 'section'; label: string }
  | { type: 'comment'; text: string }
  | { type: 'tab'; text: string }
  | { type: 'empty' };

/**
 * Reads lyrics with chords. Understands ChordPro ("[Am]text") and chord lines
 * above the lyrics, even mixed. The stored text always stays as it was entered.
 */
export function parseSheet(source: string): Line[] {
  const input = source.replaceAll('\t', '    ').split('\n').map((l) => l.trimEnd());
  const output: Line[] = [];

  for (let i = 0; i < input.length; i++) {
    const line = input[i]!;
    const next = input[i + 1];
    if (line === '') {
      output.push({ type: 'empty' });
    } else if (isTabLine(line)) {
      const block = [line];
      while (i + 1 < input.length && isTabLine(input[i + 1]!)) block.push(input[++i]!);
      output.push({ type: 'tab', text: block.join('\n') });
    } else if (isChordLine(line)) {
      if (next !== undefined && isPlainLyrics(next)) {
        output.push(lyrics(mergeChordLine(line, next)));
        i++;
      } else {
        output.push(lyrics(chordLineOnly(line)));
      }
    } else {
      const special = parseDirective(line) ?? parseSection(line);
      if (special === 'skip') continue;
      output.push(special ?? lyrics(parseInlineChords(line)));
    }
  }
  while (output.at(-1)?.type === 'empty') output.pop();
  return output;
}

/** Text that a chord line above it can belong to. */
export function isPlainLyrics(line: string): boolean {
  return (
    line !== '' &&
    !isChordLine(line) &&
    !isTabLine(line) &&
    !parseSection(line) &&
    !parseDirective(line) &&
    !parseInlineChords(line).some((p) => p.chord)
  );
}

export function parseSection(line: string): Line | undefined {
  const label = /^\s*\[([^\]]+)\]:?$/.exec(line)?.[1]?.trim();
  return label && !isChord(label) ? { type: 'section', label } : undefined;
}

const SECTION_NAMES: Record<string, string> = {
  chorus: t.sections.chorus, soc: t.sections.chorus,
  verse: t.sections.verse, sov: t.sections.verse,
  bridge: t.sections.bridge, sob: t.sections.bridge,
};

/** ChordPro directives in curly braces. Unknown ones are skipped. */
export function parseDirective(line: string): Line | 'skip' | undefined {
  const match = /^\s*\{\s*([^:}]+?)\s*(?::\s*(.*?)\s*)?\}$/.exec(line);
  if (!match) return undefined;
  const name = match[1]!.toLowerCase();
  const value = match[2] ?? '';
  if (['comment', 'c', 'comment_italic', 'ci'].includes(name) && value) {
    return { type: 'comment', text: value };
  }
  const section = SECTION_NAMES[name.replace(/^start_of_/, '')];
  if (section && (name.startsWith('start_of_') || name.startsWith('so'))) {
    return { type: 'section', label: value || section };
  }
  return 'skip';
}

export function parseInlineChords(line: string): Piece[] {
  const pieces: Piece[] = [];
  let chord = '';
  let text = '';
  const flush = () => {
    if (chord || text) pieces.push({ chord, text });
  };
  // The capture group puts bracket contents at odd positions.
  line.split(/\[([^\]]*)\]/).forEach((part, i) => {
    if (i % 2 === 0) {
      text += part;
    } else if (isChord(part.trim())) {
      flush();
      chord = part.trim();
      text = '';
    } else {
      text += `[${part}]`;
    }
  });
  flush();
  return pieces;
}

function mergeChordLine(chordLine: string, text: string): Piece[] {
  const chords = [...chordLine.matchAll(/\S+/g)];
  const padded = text.padEnd(chordLine.length);
  const pieces: Piece[] = [];
  if (chords[0]!.index > 0) pieces.push({ chord: '', text: padded.slice(0, chords[0]!.index) });
  chords.forEach((m, i) => {
    pieces.push({ chord: m[0], text: padded.slice(m.index, chords[i + 1]?.index) });
  });
  return pieces;
}

function chordLineOnly(line: string): Piece[] {
  // The spaces stay, because they show how far apart the chords are.
  return [...line.trim().matchAll(/(\S+)(\s*)/g)].map((m) => ({ chord: m[1]!, text: m[2] || ' ' }));
}

/** Splits pieces at word boundaries so long lines wrap cleanly on phones. */
function lyrics(pieces: Piece[]): Line {
  const words: Word[] = [];
  let word: Word = [];
  for (const { chord, text } of pieces) {
    const parts = text.match(/\S*\s+|\S+$/g) ?? [''];
    parts.forEach((part, i) => {
      word.push({ chord: i === 0 ? chord : '', text: part });
      if (/\s$/.test(part)) {
        words.push(word);
        word = [];
      }
    });
  }
  if (word.length > 0) words.push(word);
  return {
    type: 'lyrics',
    words,
    hasChords: pieces.some((p) => p.chord !== ''),
    hasText: pieces.some((p) => p.text.trim() !== ''),
  };
}

/** The lyrics alone, without chords, tabs, comments and parts that are not sung. */
export function plainLyrics(lines: Line[]): Line[] {
  const output: Line[] = [];
  /** Shown as soon as lyrics follow. */
  let section: Line | undefined;
  let gap = false;
  for (const line of lines) {
    if (line.type === 'section') {
      section = line;
      gap = true;
    } else if (line.type === 'empty') {
      gap = true;
    } else if (line.type === 'lyrics' && /\p{L}/u.test(textOf(line.words))) {
      if (gap && output.length) output.push({ type: 'empty' });
      if (section) output.push(section);
      section = undefined;
      gap = false;
      // Text below chords may contain extra spaces to make room for them.
      output.push(lyrics([{ chord: '', text: textOf(line.words).trim().replace(/\s+/g, ' ') }]));
    }
  }
  return output;
}

/** The lyrics alone as text that can be edited. */
export function lyricsText(source: string): string {
  return plainLyrics(parseSheet(source))
    .map((line) => (line.type === 'section' ? `[${line.label}]` : line.type === 'lyrics' ? textOf(line.words) : ''))
    .join('\n');
}

const textOf = (words: Word[]) => words.flat().map(({ text }) => text).join('');
