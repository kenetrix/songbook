// Adds lyrics to a sheet that so far only has chords.
import { t } from '../i18n';
import { isPlayable } from './chords';
import { detectChords, type BarNotes } from './detect';
import { lyricsSheet } from './lyrics';
import { parseSheet } from './sheet';
import type { Syllable } from './writtenlyrics';

/** The score that the chords came from. */
export interface ChordSource {
  bars: BarNotes[];
  /** Index of the track that is sung, if there is one. */
  melody?: number;
  /** What the file says is sung. */
  syllables?: Syllable[];
}

interface ChordOnlySheet {
  /** All chords in their order. */
  chords: string[];
  /** Names of parts by the chord with which they begin. */
  sections: Map<number, string>;
}

/** Reads a sheet without lyrics. Returns undefined if there is other text already. */
function readChordOnly(content: string): ChordOnlySheet | undefined {
  const chords: string[] = [];
  const sections = new Map<number, string>();
  for (const line of parseSheet(content)) {
    if (line.type === 'tab' || (line.type === 'lyrics' && line.hasText)) return undefined;
    if (line.type === 'section') sections.set(chords.length, line.label);
    if (line.type === 'lyrics') chords.push(...line.words.flat().map((piece) => piece.chord).filter(isPlayable));
  }
  return { chords, sections };
}

/** Whether lyrics can be added: there are chords, but nothing to sing. */
export const hasOnlyChords = (content: string) => Boolean(readChordOnly(content)?.chords.length);

/**
 * The chords of the sheet by the bars of its score, so that corrections by the
 * user survive. Undefined if they no longer fit together.
 */
function chordsByBar(chords: string[], { bars, melody }: ChordSource): string[][] | undefined {
  const detected = detectChords(bars, melody);
  if (detected.flat().length !== chords.length) return undefined;
  const rest = [...chords];
  return detected.map((bar) => rest.splice(0, bar.length));
}

/** Whether adding lyrics with this score would replace chords that the user has changed. */
export function losesChords(content: string, source: ChordSource): boolean {
  const chords = readChordOnly(content)?.chords ?? [];
  return chords.length > 0 && !chordsByBar(chords, source);
}

const guessedPart = new RegExp(`^${t.sections.part('[A-Z]')}$`);

/**
 * Writes the lyrics below the chords. The score tells when they change, without
 * one they are spread evenly.
 */
export function addLyrics(content: string, lyrics: string, source?: ChordSource): string {
  const { chords, sections } = readChordOnly(content) ?? { chords: [], sections: new Map<number, string>() };
  if (source) return lyricsSheet(source.bars, lyrics, source.melody, chordsByBar(chords, source), source.syllables);
  const bars = chords.map((_, i): BarNotes => {
    const section = sections.get(i) ?? '';
    // Verse and chorus say more than "Part A".
    return { section: guessedPart.test(section) ? '' : section, notes: [] };
  });
  return lyricsSheet(bars, lyrics, undefined, chords.map((chord) => [chord]));
}
