import { describe, expect, it } from 'vitest';
import type { BarNotes } from './detect';
import { lyricsSheet } from './lyrics';
import { placeSyllables } from './reference';
import { writtenLyrics } from './writtenlyrics';

const sung = (text: string, step = 0.25) => text.split(' ').map((part, i) => ({ time: i * step, verses: [part] }));
const bars = (...chords: string[]): BarNotes[] => chords.map((name) => ({ section: '', notes: [], chords: [{ name, start: 0 }] }));

describe('placeSyllables', () => {
  it('finds words, lines and stanzas', () => {
    const places = placeSyllables(['Mor', 'gen', 'kommt', 'a', 'bends'], 'Morgen kommt\n\nabends');
    expect(places?.map((place) => [place?.line, place?.word, place?.at, place?.stanza])).toEqual([
      [0, 0, 0, 0], [0, 0, 3, 0], [0, 1, 7, 0], [2, 0, 0, 1], [2, 0, 1, 1],
    ]);
  });

  it('ignores accents, case and punctuation', () => {
    expect(placeSyllables(['SCHO', 'NER', 'tag'], '„Schöner Tag!“')?.map((place) => place?.word)).toEqual([0, 0, 1]);
  });

  it('rejects other texts, even short ones with the same letters', () => {
    const syllables = 'der Mor gen kommt und al le ge hen wie der auf die Rei se durch das wei te Land'.split(' ');
    expect(placeSyllables(syllables, 'Tabbed by someone, corrections welcome')).toBeUndefined();
    expect(placeSyllables(syllables, 'Der Mond ist da\nAn der See', true)).toBeUndefined();
  });
});

describe('pasted lyrics with the syllables of a file', () => {
  const syllables = sung('der mor gen kommt so bald und al le ge hen fort');

  it('puts the chords on the syllables they are sung on', () => {
    const lyrics = 'Der Morgen kommt so bald\nUnd alle gehen fort';
    expect(lyricsSheet(bars('C', 'F', 'G'), lyrics, undefined, undefined, syllables)).toBe('[C]Der Morgen kommt [F]so bald\nUnd al[G]le gehen fort');
  });

  it('puts them on the same syllables for any line breaks', () => {
    const lyrics = 'Der Morgen\nkommt so\nbald und\nalle gehen fort';
    expect(lyricsSheet(bars('C', 'F', 'G'), lyrics, undefined, undefined, syllables)).toBe('[C]Der Morgen\nkommt [F]so\nbald und\nal[G]le gehen fort');
  });

  it('works for a single verse of a longer song', () => {
    expect(lyricsSheet(bars('C', 'F', 'G'), 'Und alle gehen fort', undefined, undefined, syllables)).toContain('Und al[G]le');
  });
});

it('writes the same chords with and without a text in the file', () => {
  const syllables = sung('der mor gen kommt so bald und al le ge hen fort');
  const lines = writtenLyrics(bars('C', 'F', 'G'), syllables, undefined, 'Der Morgen kommt\nso bald\nund alle gehen fort');
  expect(lines.split('\n')).toEqual(['[C]der morgen kommt', '[F]so bald', 'und al[G]le gehen fort']);
});
