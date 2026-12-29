// Writes the lyrics that a score contains, with the chords above them.
import { t } from '../i18n';
import { chordsOnly, placeBehind, writeRows, type PlacedChord, type Row } from './arrange';
import { detectChords, heading, type BarNotes } from './detect';
import { placeSyllables } from './reference';

/** The text below one note. */
export interface Syllable {
  /** In bars from the start of the song. */
  time: number;
  /** One text per verse. A hyphen at the end means that the word goes on. */
  verses: string[];
}

/** Scores do not know lines, so they break after a sentence, a pause or at this length,
 * unless the file also contains the lyrics as a text. */
const LONG_LINE = 44;
const SHORT_LINE = 18;
const SHORTEST_LINE = 10;
const PAUSE = 1.2;
/** Chords further away from any syllable belong to an interlude, in bars. */
const INTERLUDE = 1;

interface PlacedSyllable {
  time: number;
  /** Ends with a hyphen if the word goes on. */
  text: string;
  chords: string[];
  /** Chords played after it, while nobody sings. */
  interlude: string[];
  /** What a text in the file says about the beginning of the syllable. */
  start?: 'none' | 'line' | 'stanza';
}

const GERMAN = ['und', 'ich', 'nicht', 'der', 'das', 'ist', 'ein', 'mit', 'du', 'wir'];

/** Whether capital letters show where a line begins. In German all nouns have one. */
function marksLines(syllables: PlacedSyllable[]): boolean {
  const words = new Set(syllables.map(({ text }) => text.toLowerCase()));
  if (GERMAN.filter((word) => words.has(word)).length > 1) return false;
  return syllables.filter(({ text }) => isCapital(text)).length >= syllables.length / 15;
}

/** The English "I" is always written like that. */
const isCapital = (text: string) => /^\p{Lu}/u.test(text) && !/^I(?:\P{L}|$)/u.test(text);

/** Takes over words and lines from a text that contains the same lyrics. */
function followText(syllables: PlacedSyllable[], text: string) {
  const places = placeSyllables(syllables.map((syllable) => syllable.text), text);
  if (!places) return;
  syllables.forEach((syllable, i) => {
    const place = places[i];
    const next = places[i + 1];
    if (place && next && place.line === next.line && place.word === next.word && !syllable.text.endsWith('-')) syllable.text += '-';
    const previous = places[i - 1];
    if (place && previous) {
      syllable.start = place.stanza !== previous.stanza ? 'stanza' : place.line !== previous.line ? 'line' : 'none';
    }
  });
}

function splitLines(syllables: PlacedSyllable[]): PlacedSyllable[][] {
  const lines: PlacedSyllable[][] = [];
  const capitals = marksLines(syllables);
  let length = 0;
  syllables.forEach((syllable, i) => {
    const previous = syllables[i - 1];
    const wordEnded = !previous?.text.endsWith('-');
    const seemsNew =
      wordEnded &&
      (length >= LONG_LINE ||
        (length >= SHORT_LINE && (/[.,;:!?]$/.test(previous?.text ?? '') || syllable.time - (previous?.time ?? 0) >= PAUSE)) ||
        (length >= SHORTEST_LINE && capitals && isCapital(syllable.text)));
    if (!previous || previous.interlude.length || (syllable.start ? syllable.start !== 'none' : seemsNew)) {
      if (syllable.start === 'stanza') lines.push([]);
      lines.push([]);
      length = 0;
    }
    lines.at(-1)!.push(syllable);
    length += syllable.text.length;
  });
  return lines;
}

const emptyLine: Row = { type: 'other', source: '', line: { type: 'empty' } };

/** Without syllables it is the empty line between two stanzas. */
function toRows(line: PlacedSyllable[]): Row[] {
  if (!line.length) return [emptyLine];
  let text = '';
  const chords: PlacedChord[] = [];
  line.forEach((syllable, i) => {
    if (i > 0 && !line[i - 1]!.text.endsWith('-')) text += ' ';
    const start = text.length;
    text += syllable.text.replace(/-$/, '');
    // Further chords change while the syllable is held.
    const range = { end: text.length, next: i < line.length - 1 ? text.length : Infinity };
    syllable.chords.forEach((name, n) => chords.push({ name, at: n ? placeBehind(range, chords.at(-1)!) : start }));
  });
  const interlude = line.flatMap((syllable) => syllable.interlude);
  return [{ type: 'text', text, chords }, ...(interlude.length ? [chordsOnly(interlude), emptyLine] : [])];
}

/** Returns an empty text if there is nothing to sing. The notes of a file may contain the same lyrics as a text. */
export function writtenLyrics(bars: BarNotes[], syllables: Syllable[], melody?: number, notes = ''): string {
  const chords = detectChords(bars, melody).flatMap((names, bar) =>
    names.map((name, i) => ({ name, time: bar + (bars[bar]!.chords?.[i]?.start ?? i / names.length) })),
  );
  const changes = chords.filter((chord, i) => chord.name !== chords[i - 1]?.name);
  const verses = Math.max(0, ...syllables.map((syllable) => syllable.verses.findLastIndex((text) => text.trim()) + 1));

  const blocks: string[] = [];
  for (let verse = 0; verse < verses; verse++) {
    const sung = syllables
      .map(({ time, verses }): PlacedSyllable => ({ time, text: verses[verse]?.trim() ?? '', chords: [], interlude: [] }))
      .filter(({ text }) => text);
    if (!sung.length) continue;
    followText(sung, notes);
    const end = sung.at(-1)!.time + 1;
    for (const { name, time } of changes) {
      // Chords of an intro or outro have no syllable.
      if (time < sung[0]!.time - 0.5 || time > end) continue;
      const nearest = sung.reduce((best, s) => (Math.abs(s.time - time) < Math.abs(best.time - time) ? s : best));
      if (Math.abs(nearest.time - time) <= INTERLUDE) nearest.chords.push(name);
      else (sung.findLast((s) => s.time <= time) ?? nearest).interlude.push(name);
    }
    const lines = writeRows(splitLines(sung).flatMap(toRows));
    blocks.push(verses > 1 ? `${heading(`${t.sections.verse} ${verse + 1}`)}\n${lines}` : lines);
  }
  return blocks.join('\n\n');
}
