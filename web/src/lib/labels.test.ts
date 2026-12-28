import { expect, test } from 'vitest';
import { arrangementLabels } from './labels';

test('numbers only equal labels', () => {
  const guitar = { name: '', instrument: 'guitar', kind: 'chords' } as const;
  expect(arrangementLabels([guitar, { ...guitar, name: 'Solo' }, guitar])).toEqual(['Gitarre 1', 'Solo', 'Gitarre 2']);
  expect(arrangementLabels([guitar, { ...guitar, kind: 'tab' }])).toEqual(['Gitarre', 'Gitarre Tab']);
});
