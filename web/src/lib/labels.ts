import type { Arrangement } from './api/types';
import { t } from './i18n';

type Labeled = Pick<Arrangement, 'name' | 'instrument' | 'kind'>;
type Groupable = Labeled & Pick<Arrangement, 'fileId' | 'track'>;

const isTabFromFile = (a: Labeled) => a.kind === 'score' && a.instrument === 'guitar';

/** The arrangement's own name or a description based on instrument and kind. */
function baseLabel(a: Labeled): string {
  const name = a.name.trim();
  const instrument = t.instruments[a.instrument];
  if (isTabFromFile(a)) return name && name !== t.song.tab ? t.song.tabTrack(name) : t.song.tab;
  if (name) return name;
  if (a.kind === 'pages') return t.song.pagesLabel(instrument);
  return a.kind === 'tab' ? t.song.tab : instrument;
}

/** Numbers equal labels to tell them apart. */
function numbered(labels: string[]): string[] {
  return labels.map((label, i) => {
    if (labels.indexOf(label) === labels.lastIndexOf(label)) return label;
    const number = labels.slice(0, i + 1).filter((other) => other === label).length;
    return `${label} ${number}`;
  });
}

/** Labels for every single arrangement of a song. */
export const arrangementLabels = (arrangements: Labeled[]): string[] => numbered(arrangements.map(baseLabel));

/** What players choose from. The guitar tracks of one file form a single version. */
export interface Version {
  label: string;
  /** The arrangements behind it, by their position in the song. */
  tracks: { index: number; label: string }[];
}

export function versionsOf(arrangements: Groupable[]): Version[] {
  const groups = new Map<string, number[]>();
  arrangements.forEach((a, i) => {
    const key = isTabFromFile(a) ? `file ${a.fileId}` : `single ${i}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  });
  const members = [...groups.values()];
  const labels = numbered(
    members.map(([first]) => (isTabFromFile(arrangements[first!]!) ? t.song.tab : baseLabel(arrangements[first!]!))),
  );
  return members.map((indexes, i) => {
    const names = numbered(indexes.map((index) => arrangements[index]!.name.trim() || t.score.trackNamed(arrangements[index]!.track + 1, '')));
    return { label: labels[i]!, tracks: indexes.map((index, j) => ({ index, label: names[j]! })) };
  });
}
