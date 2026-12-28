const VOWELS = /[aeiouyäöüáàâéèêíìîóòôúùû]+/gi;
const GERMAN = /[äöüß]|\b(?:und|ich|nicht|der|das|ist|ein|mein)\b/i;

/** Whether a final e is spoken, as in "Liebe" but not in "love". */
export const speaksFinalE = (text: string) => GERMAN.test(text);

/**
 * Estimates where the syllables of a line begin. This is only good enough to
 * find a place for a chord, not for hyphenation.
 */
export function syllableStarts(line: string, finalE = speaksFinalE(line)): number[] {
  const starts: number[] = [];
  for (const { 0: word, index } of line.matchAll(/[\p{L}\d'’]+/gu)) {
    let vowels = [...word.matchAll(VOWELS)].map((m) => m.index);
    const silent = /[^aeiouy]e$/i.test(word) && !/[^aeiouyl]le$/i.test(word);
    if (!finalE && silent && vowels.length > 1) vowels = vowels.slice(0, -1);
    starts.push(index);
    // Later syllables start with the consonant before their vowel.
    for (const vowel of vowels.slice(1)) starts.push(index + vowel - 1);
  }
  return starts;
}
