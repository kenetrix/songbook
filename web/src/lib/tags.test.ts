import { expect, test } from 'vitest';
import { isInstrumentTag, matchingTags, requiredInstruments, sortedInstruments } from './tags';

test('finds tags regardless of case and accents', () => {
  const tags = ['Frühling', 'Lagerfeuer', 'Übung', 'Vorfrühling'];
  expect(matchingTags(tags, '')).toEqual(tags);
  expect(matchingTags(tags, ' FRUH')).toEqual(['Frühling', 'Vorfrühling']);
  expect(matchingTags(['Abendlied', 'Lied'], 'lied')).toEqual(['Lied', 'Abendlied']);
  expect(matchingTags(tags, 'x')).toEqual([]);
});

test('knows which instruments a song needs', () => {
  expect(requiredInstruments([{ kind: 'score', instrument: 'piano' }, { kind: 'chords', instrument: 'guitar' }])).toEqual(['piano']);
  expect(requiredInstruments([{ kind: 'tab', instrument: 'guitar' }])).toEqual(['guitar']);
  expect(sortedInstruments(['piano', 'guitar', 'piano'])).toEqual(['guitar', 'piano']);
  expect(isInstrumentTag('klavier ')).toBe(true);
  expect(isInstrumentTag('Klavierabend')).toBe(false);
});
