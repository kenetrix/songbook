import { expect, test } from 'vitest';
import { instrumentsOf, isInstrumentTag, matchingTags } from './tags';

test('finds tags regardless of case and accents', () => {
  const tags = ['Frühling', 'Lagerfeuer', 'Übung', 'Vorfrühling'];
  expect(matchingTags(tags, '')).toEqual(tags);
  expect(matchingTags(tags, ' FRUH')).toEqual(['Frühling', 'Vorfrühling']);
  expect(matchingTags(['Abendlied', 'Lied'], 'lied')).toEqual(['Lied', 'Abendlied']);
  expect(matchingTags(tags, 'x')).toEqual([]);
});

test('takes the instruments from the arrangements', () => {
  expect(instrumentsOf([{ instrument: 'piano' }, { instrument: 'guitar' }, { instrument: 'piano' }])).toEqual(['guitar', 'piano']);
  expect(isInstrumentTag('klavier ')).toBe(true);
  expect(isInstrumentTag('Klavierabend')).toBe(false);
});
