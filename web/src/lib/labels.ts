import type { Arrangement } from './api/types';
import { t } from './i18n';

type Labeled = Pick<Arrangement, 'name' | 'instrument' | 'kind'>;

/** The arrangement's own name or a description based on instrument and kind. */
function baseLabel(a: Labeled): string {
  const instrument = t.instruments[a.instrument];
  if (a.kind === 'pages' && !a.name.trim()) return t.song.pagesLabel(instrument);
  return a.name.trim() || (a.kind !== 'chords' && a.instrument === 'guitar' ? t.song.tabLabel(instrument) : instrument);
}

/** Labels for all arrangements of a song. Equal ones are numbered to tell them apart. */
export function arrangementLabels(arrangements: Labeled[]): string[] {
  const labels = arrangements.map(baseLabel);
  return labels.map((label, i) => {
    if (labels.indexOf(label) === labels.lastIndexOf(label)) return label;
    const number = labels.slice(0, i + 1).filter((other) => other === label).length;
    return `${label} ${number}`;
  });
}
