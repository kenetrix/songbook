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

/**
 * Instruments act as tags that every song has. They follow from its
 * arrangements, of which there is always at least one, so nobody enters them.
 */
export const instrumentsOf = (arrangements: Pick<Arrangement, 'instrument'>[]): Instrument[] =>
  (Object.keys(t.instruments) as Instrument[]).filter((name) => arrangements.some((a) => a.instrument === name));

export const isInstrumentTag = (tag: string) => Object.values(t.instruments).some((name) => plain(name) === plain(tag));
