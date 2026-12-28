// Writes the lyrics that a score contains, with the chords above them.
import { t } from '../i18n';
import { detectChords, heading, type BarNotes } from './detect';

/** The text below one note. */
export interface Syllable {
  /** In bars from the start of the song. */
  time: number;
  /** One text per verse. A hyphen at the end means that the word goes on. */
  verses: string[];
}

/** Scores do not know lines, so they break after a sentence, a pause or at this length. */
const LONG_LINE = 44;
const SHORT_LINE = 18;
const PAUSE = 1.2;

interface PlacedSyllable {
  time: number;
  text: string;
  chords: string[];
}

function splitLines(syllables: PlacedSyllable[]): PlacedSyllable[][] {
  const lines: PlacedSyllable[][] = [];
  let length = 0;
  syllables.forEach((syllable, i) => {
    const previous = syllables[i - 1];
    const wordEnded = !previous?.text.endsWith('-');
    const isBreak =
      !previous ||
      (wordEnded &&
        (length >= LONG_LINE ||
          (length >= SHORT_LINE && (/[.,;:!?]$/.test(previous.text) || syllable.time - previous.time >= PAUSE))));
    if (isBreak) {
      lines.push([]);
      length = 0;
    }
    lines.at(-1)!.push(syllable);
    length += syllable.text.length;
  });
  return lines;
}

function writeLine(line: PlacedSyllable[]): string[] {
  let text = '';
  let above = '';
  line.forEach((syllable, i) => {
    if (i > 0 && !line[i - 1]!.text.endsWith('-')) text += ' ';
    for (const chord of syllable.chords) {
      above = above.padEnd(Math.max(text.length, above ? above.length + 1 : 0)) + chord;
    }
    text += syllable.text.replace(/-$/, '');
  });
  return above ? [above, text] : [text];
}

/** Returns an empty text if there is nothing to sing. */
export function writtenLyrics(bars: BarNotes[], syllables: Syllable[], melody?: number): string {
  const chords = detectChords(bars, melody).flatMap((names, bar) =>
    names.map((name, i) => ({ name, time: bar + (bars[bar]!.chords?.[i]?.start ?? i / names.length) })),
  );
  const changes = chords.filter((chord, i) => chord.name !== chords[i - 1]?.name);
  const verses = Math.max(0, ...syllables.map((syllable) => syllable.verses.length));

  const blocks: string[] = [];
  for (let verse = 0; verse < verses; verse++) {
    const sung = syllables
      .map(({ time, verses }): PlacedSyllable => ({ time, text: verses[verse]?.trim() ?? '', chords: [] }))
      .filter(({ text }) => text);
    if (!sung.length) continue;
    const end = sung.at(-1)!.time + 1;
    for (const { name, time } of changes) {
      // Chords of an intro or outro have no syllable.
      if (time < sung[0]!.time - 0.5 || time > end) continue;
      const nearest = sung.reduce((best, s) => (Math.abs(s.time - time) < Math.abs(best.time - time) ? s : best));
      nearest.chords.push(name);
    }
    const lines = splitLines(sung).flatMap(writeLine);
    blocks.push([...(verses > 1 ? [heading(`${t.sections.verse} ${verse + 1}`)] : []), ...lines].join('\n'));
  }
  return blocks.join('\n\n');
}
