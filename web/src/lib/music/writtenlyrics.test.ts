import { expect, test } from 'vitest';
import { writtenLyrics } from './writtenlyrics';

const syllables = (text: string, step = 0.25) => text.split(' ').map((part, i) => ({ time: i * step, verses: [part, '', ''] }));
const bars = (count: number) => Array.from({ length: count }, () => ({ section: '', notes: [] }));

test('takes words and lines from a text in the file', () => {
  const sung = syllables('Mor gen kommt der Tag und a bends geht er schla fen');
  const notes = 'Tabbed by someone\r\n\r\nMorgen kommt der Tag\r\nund abends\r\n\r\ngeht er schlafen';
  expect(writtenLyrics(bars(4), sung, { notes })).toBe('[Strophe 1]\nMorgen kommt der Tag\nund abends\n\n[Strophe 2]\ngeht er schlafen');
});

test('ignores a text about something else', () => {
  expect(writtenLyrics(bars(1), syllables('la la la'), { notes: 'Tabbed by someone, 1999' })).toBe('la la la');
});

test('begins lines at capital letters', () => {
  const sung = syllables("The sun comes up today And I will sing a song I'm glad to see The day goes on");
  expect(writtenLyrics(bars(5), sung)).toBe("The sun comes up today\nAnd I will sing a song I'm glad to see\nThe day goes on");
});

test('does not begin lines at German nouns', () => {
  expect(writtenLyrics(bars(3), syllables('und der liebe Morgen ist ein Tag'))).toBe('und der liebe Morgen ist ein Tag');
});

test('writes chords without singing on a line of their own', () => {
  const chords = ['C', 'F', 'G', 'Am', 'F', 'C'].map((name) => ({ section: '', notes: [], chords: [{ name, start: 0 }] }));
  const sung = [{ time: 0, verses: ['la'] }, { time: 5, verses: ['Hey'] }];
  expect(writtenLyrics(chords, sung)).toBe('[C]la[F]\n[G] [Am]\n\n[F]Hey[C]');
});

test('uses the names of parts in the file', () => {
  const named = ['Verse 1', '', 'Chorus 1', ''].map((section) => ({ section, notes: [] }));
  const sung = syllables('Der Mor gen kommt so bald Komm und sing mit mir ein Lied', 0.3);
  const notes = 'Der Morgen kommt so bald\nKomm und sing mit mir ein Lied';
  expect(writtenLyrics(named, sung, { notes })).toBe('[Strophe 1]\nDer Morgen kommt so bald\n\n[Refrain]\nKomm und sing mit mir ein Lied');
});
