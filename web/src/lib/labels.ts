import type { Arrangement } from './api/types';
import { t } from './i18n';
import { parseSheet, plainLyrics } from './music/sheet';

/** What players choose from. A song has at most one version of each type. */
export type VersionType = 'lyrics' | 'chords' | 'tab' | 'notes' | 'pages';

export interface Version {
  type: VersionType;
  /** The arrangements behind it, by their position in the song. */
  tracks: { index: number; label: string }[];
}

type Groupable = Pick<Arrangement, 'name' | 'instrument' | 'kind' | 'track'>;

const typeOrder: VersionType[] = ['lyrics', 'chords', 'tab', 'notes', 'pages'];

export const hasTrack = ({ tracks }: Version, position: number) => tracks.some(({ index }) => index === position);

function typeOf({ kind, instrument }: Groupable): VersionType {
  if (kind === 'score') return instrument === 'guitar' ? 'tab' : 'notes';
  return kind;
}

/** The arrangement's own name or a description, to tell it apart within its version. */
function trackLabel({ name, kind, track, instrument }: Groupable): string {
  return name.trim() || (kind === 'score' ? t.score.trackNamed(track + 1, '') : t.instruments[instrument]);
}

/** Numbers equal labels to tell them apart. */
function numbered(labels: string[]): string[] {
  return labels.map((label, i) => {
    if (labels.indexOf(label) === labels.lastIndexOf(label)) return label;
    const number = labels.slice(0, i + 1).filter((other) => other === label).length;
    return `${label} ${number}`;
  });
}

function group<A extends Groupable>(arrangements: A[], typesOf: (arrangement: A) => VersionType[]): Version[] {
  const types = arrangements.map(typesOf);
  return typeOrder.flatMap((type) => {
    const indexes = [...arrangements.keys()].filter((i) => types[i]!.includes(type));
    const labels = numbered(indexes.map((i) => trackLabel(arrangements[i]!)));
    return indexes.length ? [{ type, tracks: indexes.map((index, i) => ({ index, label: labels[i]! })) }] : [];
  });
}

/** The versions as they are stored and edited. */
export const versionsOf = (arrangements: Groupable[]) => group(arrangements, (a) => [typeOf(a)]);

/** The versions for playing. Chords with lyrics can also be read as lyrics alone, unless there is a separate text. */
export function playableVersionsOf(arrangements: (Groupable & Pick<Arrangement, 'content'>)[]): Version[] {
  const hasOwnLyrics = arrangements.some((a) => a.kind === 'lyrics');
  return group(arrangements, (a) => {
    if (a.kind !== 'chords' || hasOwnLyrics) return [typeOf(a)];
    const lines = parseSheet(a.content);
    const hasLyrics = plainLyrics(lines).length > 0;
    const hasChords = lines.some((line) => line.type === 'lyrics' && line.hasChords);
    const types: VersionType[] = hasLyrics ? ['lyrics'] : [];
    return hasChords || !hasLyrics ? [...types, 'chords'] : types;
  });
}
