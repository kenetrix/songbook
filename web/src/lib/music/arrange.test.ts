import { describe, expect, it } from 'vitest';
import {
  breakBefore, canJoinPrevious, chordsOf, inlineChords, joinNextWord, joinPrevious, moveChords, parseRows, readChords, rewriteWord, setChords, wordsOf, writeRows, type Row,
} from './arrange';

const change = (source: string, action: (rows: Row[]) => Row[]) => writeRows(action(parseRows(source)));

describe('reading and writing', () => {
  it.each([
    ['chords above the text', 'Am      G\nMorgen kommt'],
    ['chords in the text', '[Am]Mor[G]gen'],
    ['chords alone', '[Intro]\nAm  G  C'],
    ['everything else', '[Refrain]\n\n{c: leise}\ne|--0--|\nMorgen kommt'],
    ['chords behind the text', 'Am        G\nMorgen'],
    ['bar lines', '| Am  | G   |'],
  ])('keeps %s', (_, source) => expect(change(source, (rows) => rows)).toBe(source));

  it('puts the chords before their syllable', () => {
    expect(writeRows([{ type: 'text', text: 'so ist es', chords: [{ name: 'Asus4', at: 0 }, { name: 'A', at: 3 }] }])).toBe('[Asus4]so [A]ist es');
  });

  it('keeps chords alone apart from text without chords', () => {
    const rows = parseRows('Am  G\n\nMorgen');
    expect(parseRows(writeRows([rows[0]!, rows[2]!]))).toHaveLength(2);
  });
});

describe('inlineChords', () => {
  it.each([
    ['chords above the text', 'Am     G\nMorgen kommt', '[Am]Morgen [G]kommt'],
    ['a chord just before a word', 'Am    G\nMorgen kommt', '[Am]Morgen [G]kommt'],
    ['chords behind the text', 'Am        G\nMorgen', '[Am]Morgen[G]'],
    ['chords within a syllable', '                   G  Am\nMorgen kommt der Tag schlafen', 'Morgen kommt der [G]Tag [Am]schlafen'],
    ['extra spaces that made room for chords', 'E   Esus4 E\nich komme  bald', '[E]ich [Esus4]komme [E]bald'],
    ['chords alone', 'Am          G', '[Am]          [G]'],
  ])('converts %s', (_, source, expected) => {
    expect(inlineChords(source)).toBe(expected);
    expect(inlineChords(expected)).toBe(expected);
  });

  it.each(['| Am  | G   | x2', '[Refrain]\n\n{c: leise}\ne|--0--|\nMorgen  kommt', '[Am]Mor[G]gen  kommt', ''])('keeps %j', (source) =>
    expect(inlineChords(source)).toBe(source));
});

describe('lines', () => {
  const source = 'Am           G\nMorgen kommt bald und';

  it('takes the chords along to a new line', () => {
    expect(change(source, (rows) => breakBefore(rows, 0, 2))).toBe('[Am]Morgen kommt\n[G]bald und');
    expect(change(source, (rows) => breakBefore(rows, 0, 0))).toBe(source);
  });

  it('joins what was broken', () => {
    expect(change(source, (rows) => joinPrevious(breakBefore(rows, 0, 2), 1))).toBe('[Am]Morgen kommt [G]bald und');
  });

  it('leaves room for a chord after the last word', () => {
    expect(change('C   G\nso\nAm\nist es', (rows) => joinPrevious(rows, 1))).toBe('[C]so  [G] [Am]ist es');
  });

  it('joins only lines with text', () => {
    const rows = parseRows('[Refrain]\nMorgen\nAm G');
    expect([0, 1, 2].map((row) => canJoinPrevious(rows, row))).toEqual([false, false, false]);
  });
});

describe('words', () => {
  it('joins torn syllables and moves the chords behind them', () => {
    expect(change('Am      G\nMor gen kommt', (rows) => joinNextWord(rows, 0, 0))).toBe('[Am]Morgen [G]kommt');
  });

  it('rewrites a word', () => {
    expect(change('Am     G\nMorgen kommt', (rows) => rewriteWord(rows, 0, 0, 'Heute abend'))).toBe('[Am]Heute abend [G]kommt');
    expect(change('Am     G\nMorgen kommt', (rows) => rewriteWord(rows, 0, 0, ''))).toContain('kommt');
    expect(change('Am\nMorgen', (rows) => rewriteWord(rows, 0, 0, ''))).toBe('[Am]');
  });

  it('counts what comes before the first word as part of it', () => {
    const [row] = parseRows('Am  C\n    Morgen');
    if (row?.type !== 'text') throw new Error();
    expect(wordsOf(row)).toHaveLength(1);
    expect(chordsOf(row, wordsOf(row)[0]!)).toHaveLength(2);
  });
});

describe('chords', () => {
  it('sets, changes and removes them', () => {
    expect(change('Morgen kommt', (rows) => setChords(rows, 0, 1, ['G']))).toBe('Morgen [G]kommt');
    expect(change('       G\nMorgen kommt', (rows) => setChords(rows, 0, 1, ['Am7']))).toBe('Morgen [Am7]kommt');
    expect(change('       G\nMorgen kommt', (rows) => setChords(rows, 0, 1, []))).toBe('Morgen kommt');
    expect(change('Morgen kommt', (rows) => setChords(rows, 0, 0, ['E', 'Esus4', 'E']))).toBe('[E]Morgen[Esus4][E] kommt');
    expect(change('Am  G', (rows) => setChords(rows, 0, 0, ['C', 'D']))).toBe('[C] [D]');
  });

  it('moves them to the next word', () => {
    expect(change('Am\nMorgen kommt', (rows) => moveChords(rows, 0, 0, 1))).toBe('Morgen [Am]kommt');
    expect(change('Am\nMorgen kommt', (rows) => moveChords(rows, 0, 0, -1))).toBe('Am\nMorgen kommt');
  });

  it('understands what is typed', () => {
    expect(readChords(' am, g7 ')).toEqual(['Am', 'G7']);
    expect(readChords('')).toEqual([]);
    expect(readChords('hallo')).toBeUndefined();
  });
});
