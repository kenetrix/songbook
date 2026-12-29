import { describe, expect, it } from 'vitest';
import { t } from '../i18n';
import { isChord, isChordLine } from './chords';
import { lyricsText, parseSheet, type Line } from './sheet';

/** Short notation: "(Am)text", words separated by |. */
function show(line: Line | undefined): string {
  if (line?.type !== 'lyrics') return JSON.stringify(line);
  return line.words.map((w) => w.map((p) => (p.chord ? `(${p.chord})` : '') + p.text).join('')).join('|');
}

describe('chord detection', () => {
  it.each(['A', 'Am', 'Bb', 'F#m7', 'Cmaj7', 'Dsus4', 'G/B', 'E7#9', 'Bm7b5', 'Cadd9', 'N.C.'])(
    'accepts %s',
    (c) => expect(isChord(c)).toBe(true),
  );
  it.each(['Hello', 'Am.', 'Do', 'End', 'H', 'Chorus', 'Add', ''])('rejects "%s"', (c) =>
    expect(isChord(c)).toBe(false),
  );

  it('tells chord lines from lyrics', () => {
    expect(isChordLine('Am   F  | C  G x2')).toBe(true);
    expect(isChordLine('A morning')).toBe(false);
    expect(isChordLine('| - |')).toBe(false);
  });
});

describe('parseSheet', () => {
  it('reads ChordPro, even inside a word', () => {
    expect(show(parseSheet('[Am]Hello my [F]love[C]ly world')[0])).toBe('(Am)Hello |my |(F)love(C)ly |world');
  });

  it('merges chord lines with the lyrics below', () => {
    const lines = parseSheet('    Am        F\nThe river runs down');
    expect(lines).toHaveLength(1);
    expect(show(lines[0])).toBe('The |(Am)river |runs(F) |down');
  });

  it('keeps chords beyond the end of the lyrics', () => {
    expect(show(parseSheet('C         G\nHush')[0])).toBe('(C)Hush      |(G) ');
  });

  it('shows chord lines without lyrics on their own', () => {
    const lines = parseSheet('C G\n\n[Chorus]\nAm F\n[Am]La');
    expect(lines.map((l) => l.type)).toEqual(['lyrics', 'empty', 'section', 'lyrics', 'lyrics']);
    expect(show(lines[0])).toBe('(C) |(G) ');
  });

  it('recognizes sections and directives', () => {
    expect(parseSheet('{title: X}\n{soc}\n{c: softly}\n[Verse 1]')).toEqual([
      { type: 'section', label: t.sections.chorus },
      { type: 'comment', text: 'softly' },
      { type: 'section', label: 'Verse 1' },
    ]);
  });

  it('keeps tablature unchanged in one block', () => {
    const tab = 'e|--0--2--|\nB|--1--3--|';
    expect(parseSheet(tab)).toEqual([{ type: 'tab', text: tab }]);
  });

  it('keeps square brackets that are not chords', () => {
    expect(show(parseSheet('Text [softly] goes on')[0])).toBe('Text |[softly] |goes |on');
  });
});

it('takes the lyrics out of the chords', () => {
  expect(lyricsText('[Verse 1]\n[Am]La la [G]la\n\nC   G\nLa  la\n[Outro]\nAm G')).toBe('[Verse 1]\nLa la la\n\nLa la');
});
