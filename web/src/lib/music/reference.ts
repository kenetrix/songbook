// Files contain lyrics as syllables below the notes, without words and lines.
// Those are known from a normal text of the same lyrics, which is either in the
// file as well or pasted by the user.

export interface Place {
  line: number;
  word: number;
  /** Position in the text of the line. */
  at: number;
  /** Counts the parts between empty lines. */
  stanza: number;
}

const MAX_LETTERS = 5000;
/** Share of the letters that must be found again. */
const MIN_MATCH = 0.8;
/** Fewer letters in a row also match by chance. */
const MIN_RUN = 4;

const lettersOf = (text: string) => [...text.normalize('NFD').toLowerCase()].filter((letter) => /[\p{L}\p{N}]/u.test(letter));

/**
 * Finds where in a text each syllable is. Undefined if the text is about
 * something else. A partial text may leave out much of what is sung.
 */
export function placeSyllables(syllables: string[], text: string, partial = false): (Place | undefined)[] | undefined {
  const sung = syllables.flatMap((syllable, index) => lettersOf(syllable).map((letter) => ({ letter, index })));
  const written: (Place & { letter: string })[] = [];
  let stanza = 0;
  text.split(/\r\n|\r|\n/).forEach((source, line) => {
    if (!source.trim()) stanza++;
    [...source.matchAll(/\S+/g)].forEach((part, word) => {
      let at = part.index;
      for (const character of part[0]) {
        written.push(...lettersOf(character).map((letter) => ({ letter, line, word, at, stanza })));
        at += character.length;
      }
    });
  });
  const [rows, columns] = [sung.length, written.length];
  if (!rows || !columns || rows > MAX_LETTERS || columns > MAX_LETTERS) return undefined;

  // Finds the largest agreement of both, because repetitions may be missing in
  // either of them. Letters in a row count more than the same ones scattered
  // over the text.
  const IN_A_ROW = 3;
  const width = columns + 1;
  const best = new Uint16Array((rows + 1) * width);
  const matched = new Uint16Array((rows + 1) * width);
  const isMatch = (i: number, j: number) => i < rows && j < columns && sung[i]!.letter === written[j]!.letter;
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = columns - 1; j >= 0; j--) {
      const at = i * width + j;
      const diagonal = at + width + 1;
      if (isMatch(i, j)) matched[at] = 1 + Math.max(best[diagonal]!, isMatch(i + 1, j + 1) ? matched[diagonal]! + IN_A_ROW : 0);
      best[at] = Math.max(matched[at]!, best[at + width]!, best[at + 1]!);
    }
  }

  const places: (Place | undefined)[] = syllables.map(() => undefined);
  let found = 0;
  let run = 0;
  let inRow = false;
  for (let i = 0, j = 0; i < rows && j < columns; ) {
    const at = i * width + j;
    if (isMatch(i, j) && (inRow || matched[at] === best[at])) {
      const { line, word, at: position, stanza } = written[j]!;
      places[sung[i]!.index] ??= { line, word, at: position, stanza };
      run++;
      if (run >= MIN_RUN) found += run === MIN_RUN ? MIN_RUN : 1;
      const diagonal = at + width + 1;
      inRow = isMatch(i + 1, j + 1) && matched[diagonal]! + IN_A_ROW >= best[diagonal]!;
      if (!inRow) run = 0;
      i++;
      j++;
    } else if (best[at + width]! >= best[at + 1]!) i++;
    else j++;
  }
  if (found < MIN_MATCH * (partial ? Math.min(rows, columns) : rows)) return undefined;
  return places;
}
