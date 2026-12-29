import { t } from './i18n';
import type { Arrangement, Instrument } from './api/types';

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Tags that contain the text, those that begin with it first. */
export function matchingTags(tags: string[], query: string): string[] {
  const wanted = plain(query);
  const found = tags.filter((tag) => plain(tag).includes(wanted));
  const begins = (tag: string) => plain(tag).startsWith(wanted);
  return [...found.filter(begins), ...found.filter((tag) => !begins(tag))];
}

/** Instruments that a song has in any case because of its tabs and the tracks of files. */
export const requiredInstruments = (arrangements: Pick<Arrangement, 'instrument' | 'kind'>[]): Instrument[] =>
  arrangements.flatMap(({ kind, instrument }) => (kind === 'tab' ? ['guitar'] : kind === 'score' ? [instrument] : []));

/** Every instrument once and in the usual order. */
export const sortedInstruments = (names: Instrument[]): Instrument[] =>
  (Object.keys(t.instruments) as Instrument[]).filter((name) => names.includes(name));

/** They act as tags, so nobody has to enter them as such. */
export const isInstrumentTag = (tag: string) => Object.values(t.instruments).some((name) => plain(name) === plain(tag));
