const CHORD =
  /^[A-G](?:#|b|♯|♭)?(?:maj|min|dim|aug|sus|add|m|M|°|ø|Δ|\+|-|\(|\)|,|#|b|♯|♭|\d)*(?:\/[A-G](?:#|b|♯|♭)?)?$/;
const NO_CHORD = /^N\.?C\.?$/i;
/** Symbols allowed next to chords in chord lines. */
const CHORD_LINE_FILLER = /^(?:\||\|\||-|–|\/|%|\.|\(?x\d+\)?|\(?\d+x\)?)$/i;

export function isChord(token: string): boolean {
  return CHORD.test(token) || NO_CHORD.test(token);
}

/** Whether a symbol above the lyrics is a chord that can be played. */
export const isPlayable = (token: string) => CHORD.test(token);

/** Recognizes lines like "Am   F   C" that consist of chords only. */
export function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/);
  return tokens.some(isChord) && tokens.every((t) => isChord(t) || CHORD_LINE_FILLER.test(t));
}

/** Recognizes tablature lines like "e|--0--2--|". */
export function isTabLine(line: string): boolean {
  return /^\s*(?:[A-Ga-g][#b]?)?\s*[|:].*-{2}/.test(line);
}
