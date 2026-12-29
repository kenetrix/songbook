// Puts detected chords above lyrics that the user has pasted.
import { t } from '../i18n';
import { chordRows, detectChords, heading, sectionNames, type BarNotes } from './detect';
import { placeSyllables } from './reference';
import { parseSheet } from './sheet';
import { nameVerses } from './structure';
import { speaksFinalE, syllableStarts } from './syllables';
import type { Syllable } from './writtenlyrics';

// All times are counted in bars from the start of the song.
interface SungNote {
  start: number;
  end: number;
  /** Where its syllable is in the line, if the file tells. */
  column?: number;
}
interface TimedChord {
  time: number;
  name: string;
}
interface LyricsLine {
  text: string;
  /** Where the syllables begin in the text. */
  syllables: number[];
  /** First line after a blank line or heading. */
  startsVerse: boolean;
}

/** Breaks longer than this are written as lines of their own, in bars. */
const LONG_BREAK = 4;

const HEADING = /^(?:strophe|refrain|verse|chorus|pre-?chorus|bridge|intro|outro|solo)\s*\d*\s*:?$/i;
const isMarkup = (line: string) => /^(?:\[[^\]]*\]:?|\{.*\})$/.test(line);

function sungNotes(bars: BarNotes[], melody: number): SungNote[] {
  const result: SungNote[] = [];
  bars.forEach((bar, index) => {
    const own = bar.notes.filter((note) => note.track === melody).sort((a, b) => a.start - b.start);
    for (const note of own) {
      const start = index + note.start;
      const last = result.at(-1);
      // Tied notes and second voices do not carry a syllable of their own.
      if (last && (note.tied || start - last.start < 0.01)) last.end = Math.max(last.end, start + note.duration);
      else result.push({ start, end: start + note.duration });
    }
  });
  return result;
}

/**
 * Finds the notes on which each line is sung: about as many as the line has
 * syllables, with breaks between the lines. Notes and lines may be left over,
 * because lyrics from elsewhere rarely match the file completely.
 */
export function matchLines(lines: LyricsLine[], notes: SungNote[]): SungNote[][] {
  const syllableCount = lines.reduce((sum, { syllables }) => sum + Math.max(1, syllables.length), 0);
  /** Cheaper if the lyrics are only a part of the song, or few lines would be stretched over all of it. */
  const SKIPPED_NOTE = 0.7 * Math.min(1, syllableCount / Math.max(1, notes.length));
  /** The lines of a verse follow each other, so hardly any notes are left out between them. */
  const SKIPPED_NOTE_IN_VERSE = 2;
  const SKIPPED_LINE = 5;
  /** Cost of a line beginning at a note, low after a break. */
  const boundary = (note: number, startsVerse: boolean) => {
    if (note === 0 || note === notes.length) return 0;
    const distance = notes[note]!.start - notes[note - 1]!.start;
    const tooLong = startsVerse ? 0 : Math.min(4, Math.max(0, distance - LONG_BREAK));
    return 2 * (1 - Math.min(1, distance)) + (startsVerse ? 1 - Math.min(1, distance / 3) : tooLong);
  };

  // best[n]: lowest cost with the lines so far on the first n notes.
  let best = notes.map((_, n) => n * SKIPPED_NOTE);
  best.push(notes.length * SKIPPED_NOTE);
  /** First note per line and end, or -1 for a line without notes. */
  const choices: number[][] = [];

  for (const [index, { syllables, startsVerse }] of lines.entries()) {
    const skipped = lines[index + 1]?.startsVerse === false ? SKIPPED_NOTE_IN_VERSE : SKIPPED_NOTE;
    const expected = Math.max(1, syllables.length);
    const longest = 2 * expected + 4;
    const next = best.map((cost) => cost + SKIPPED_LINE);
    const choice = best.map(() => -1);
    for (let from = 0; from < notes.length; from++) {
      const base = best[from]! + boundary(from, startsVerse);
      let breaks = 0;
      for (let to = from + 1; to <= Math.min(notes.length, from + longest); to++) {
        if (to - from > 1) {
          const distance = notes[to - 1]!.start - notes[to - 2]!.start;
          breaks += Math.max(0, Math.min(distance, 4) - 1) * 0.7;
        }
        const cost = base + breaks + Math.abs(to - from - expected) / Math.sqrt(expected);
        if (cost < next[to]!) {
          next[to] = cost;
          choice[to] = from;
        }
      }
    }
    // Notes after the line may stay unused, marked by -2.
    for (let n = 1; n <= notes.length; n++) {
      if (next[n - 1]! + skipped < next[n]!) {
        next[n] = next[n - 1]! + skipped;
        choice[n] = -2;
      }
    }
    best = next;
    choices.push(choice);
  }

  const result: SungNote[][] = [];
  let end = notes.length;
  for (const choice of choices.reverse()) {
    while (choice[end] === -2) end--;
    const from = choice[end]!;
    result.unshift(from < 0 ? [] : notes.slice(from, end));
    if (from >= 0) end = from;
  }
  return result;
}

/** The notes of each line, if the file contains the same lyrics as syllables. */
function alignLines(lines: LyricsLine[], syllables: Syllable[]): SungNote[][] | undefined {
  // Verses on the same notes cannot be told apart by time.
  if (syllables.some(({ verses }) => verses.slice(1).some((text) => text.trim()))) return undefined;
  const places = placeSyllables(syllables.map(({ verses }) => verses[0] ?? ''), lines.map(({ text }) => text).join('\n'), true);
  if (!places) return undefined;
  const result = lines.map((): SungNote[] => []);
  places.forEach((place, i) => {
    const start = syllables[i]!.time;
    if (place) result[place.line]!.push({ start, end: Math.min(start + 0.5, syllables[i + 1]?.time ?? Infinity), column: place.at });
  });
  return result;
}

/** Without a melody every line gets the same number of bars. */
function spreadLines(lines: LyricsLine[], chords: string[][]): SungNote[][] {
  const first = Math.max(0, chords.findIndex((bar) => bar.length > 0));
  const perLine = [8, 4, 2, 1].find((n) => n * lines.length <= chords.length - first) ?? 1;
  return lines.map(({ syllables }, i) => {
    const step = perLine / Math.max(1, syllables.length);
    const start = first + i * perLine;
    return start < chords.length ? syllables.map((_, s) => ({ start: start + s * step, end: start + (s + 1) * step })) : [];
  });
}

/** Moments at which the chord changes. */
function chordChanges(chords: string[][], bars: BarNotes[]): TimedChord[] {
  const all = chords.flatMap((bar, i) => {
    const written = bars[i]?.chords;
    return bar.map((name, n) => ({ time: i + (written?.length === bar.length ? written[n]!.start : n / bar.length), name }));
  });
  return all.filter((chord, i) => chord.name !== all[i - 1]?.name);
}

function chordLine(line: LyricsLine, notes: SungNote[], changes: TimedChord[], end: number): string {
  const start = notes[0]!.start;
  const placed: { name: string; column: number }[] = [];

  // The chord that already sounds, unless the line only begins with an upbeat.
  const current = changes.findLast((chord) => chord.time <= start + 0.05);
  const during = changes.filter((chord) => chord.time > start + 0.05 && chord.time < end - 0.05);
  if (current && (during[0]?.time ?? end) - start >= 0.6) placed.push({ name: current.name, column: 0 });

  for (const { time, name } of during) {
    let nearest = 0;
    notes.forEach((note, i) => {
      if (Math.abs(note.start - time) < Math.abs(notes[nearest]!.start - time)) nearest = i;
    });
    const isAfterText = time - notes.at(-1)!.start > 0.5;
    const share = notes.length > 1 ? nearest / (notes.length - 1) : 0;
    const syllable = notes[nearest]!.column ?? line.syllables[Math.round(share * (line.syllables.length - 1))] ?? 0;
    placed.push({ name, column: isAfterText ? line.text.length + 1 : syllable });
  }

  let text = '';
  for (const { name, column } of placed) {
    text = text.padEnd(Math.max(column, text ? text.length + 1 : 0)) + name;
  }
  return text;
}

/**
 * Headings for the lines that begin a verse. Names in the file are better than
 * guessed ones.
 */
function verseHeadings(lines: LyricsLine[], sung: SungNote[][], bars: BarNotes[], changes: TimedChord[], hasMelody: boolean): string[] {
  const starts = lines.flatMap((line, i) => (line.startsVerse ? [i] : []));
  const times = starts.map((from, v) => sung.slice(from, starts[v + 1]).find((notes) => notes.length)?.[0]?.start);
  const written = sectionNames(bars);

  if (written.size) {
    let used = -1;
    return times.map((time) => {
      // The voice may begin with an upbeat before the part.
      const bar = time === undefined ? -1 : Math.max(-1, ...[...written.keys()].filter((b) => b <= time + 1));
      if (bar <= used) return '';
      used = bar;
      return written.get(bar)!;
    });
  }
  return nameVerses(
    starts.map((from, v) => {
      const verse = lines.slice(from, starts[v + 1]);
      const begin = times[v];
      const end = sung.slice(from, starts[v + 1]).findLast((notes) => notes.length)?.at(-1)?.end;
      const isKnown = hasMelody && begin !== undefined && end !== undefined;
      return {
        text: verse.map((line) => line.text).join('\n'),
        chords: isKnown ? changes.filter(({ time }) => time > begin - 0.05 && time < end).map(({ name }) => name) : [],
      };
    }),
  );
}

/**
 * Writes the lyrics with the chords of a score above them. The melody is the
 * track that is sung. Lyrics that already have chords stay as they are. The
 * chords of every bar are detected, unless they are given. Syllables from the
 * file tell exactly when something is sung, otherwise it is guessed.
 */
export function lyricsSheet(
  bars: BarNotes[],
  lyrics: string,
  melody?: number,
  chords: string[][] = detectChords(bars, melody),
  syllables: Syllable[] = [],
): string {
  const input = lyrics.replaceAll('\r', '').trim().split('\n').map((line) => line.trim());
  if (parseSheet(lyrics).some((line) => line.type === 'lyrics' && line.hasChords)) return lyrics.trim();

  const finalE = speaksFinalE(lyrics);
  const isText = (line: string | undefined) => line !== undefined && line !== '' && !isMarkup(line) && !HEADING.test(line);
  const lines = input.flatMap((text, i): LyricsLine[] =>
    isText(text) ? [{ text, syllables: syllableStarts(text, finalE), startsVerse: !isText(input[i - 1]) }] : [],
  );

  const changes = chordChanges(chords, bars);
  const sung =
    alignLines(lines, syllables) ??
    (melody === undefined ? spreadLines(lines, chords) : matchLines(lines, sungNotes(bars, melody)));

  // Headings that the user has entered are not mixed with guessed ones.
  const hasHeadings = input.some((line) => line !== '' && !isText(line));
  const headings = hasHeadings ? [] : verseHeadings(lines, sung, bars, changes, melody !== undefined);

  const output: string[] = [];
  /** Text waiting for the break before the next line to be written. */
  let waiting: string[] = [];
  let position = 0;
  let index = 0;
  const writeBreak = (from: number, to: number, name: string) => {
    const rows = chordRows(chords.slice(Math.ceil(from - 0.05), Math.floor(to + 0.05)));
    // Blank lines keep the chords from being read as part of the lyrics below.
    if (rows.length) output.push('', ...(hasHeadings ? [] : [heading(name)]), ...rows.flatMap((row) => [row, '']));
  };

  for (const text of input) {
    if (!isText(text)) {
      waiting.push(HEADING.test(text) ? `[${text.replace(/\s*:$/, '')}]` : text);
      continue;
    }
    const line = lines[index]!;
    const notes = sung[index]!;
    const next = sung.slice(index + 1).find((other) => other.length)?.[0]?.start ?? chords.length;
    index++;
    if (notes.length && notes[0]!.start - position >= 1) {
      writeBreak(position, notes[0]!.start, position === 0 ? t.sections.intro : t.sections.interlude);
    }
    output.push(...waiting);
    waiting = [];
    if (line.startsVerse) {
      const name = headings.shift();
      if (name) output.push(heading(name));
    }
    if (notes.length) {
      const last = notes.at(-1)!;
      position = next - last.end > LONG_BREAK ? Math.ceil(last.end - 0.05) : next;
      const above = chordLine(line, notes, changes, position);
      if (above) output.push(above);
    }
    output.push(text);
  }
  writeBreak(position, chords.length, t.sections.outro);
  output.push(...waiting);
  return output.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
