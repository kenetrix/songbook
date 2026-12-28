import { Settings, exporter, importer } from '@coderline/alphatab';
import { expect, test } from 'vitest';
import { readScore } from './score';

/** A tiny piece written for this test, converted to a Guitar Pro 7 file. */
function guitarProFile(): Uint8Array<ArrayBuffer> {
  const settings = new Settings();
  const score = importer.ScoreLoader.loadAlphaTex(
    String.raw`
      \title "Etüde" \artist "Test" \tempo 96
      \track "Lead" \staff {tabs} \tuning (E4 B3 G3 D3 A2 D2) \capo 2 r.1 | 0.6.4 2.5 2.4 0.3 | 0.6.1
      \track "Silent" \staff {tabs} r.1 | r.1 | r.1
      \track "Keys" \staff {score} \tuning piano \instrument acousticgrandpiano c4.1 | r.1 | r.1`,
    settings,
  );
  return new exporter.Gp7Exporter().export(score, settings) as Uint8Array<ArrayBuffer>;
}

test('describes the tracks with notes', async () => {
  const info = await readScore(guitarProFile());
  expect(info).toMatchObject({ title: 'Etüde', artist: 'Test', tempo: 96 });
  expect(info.bars).toHaveLength(3);
  expect(info.bars[0]!.notes).toEqual([{ pitch: 60, start: 0, duration: 1, track: 2, tied: false }]);
  expect(info.tracks).toEqual([
    { index: 0, name: 'Lead', instrument: 'guitar', notes: 5, firstBar: 2, lastBar: 3, usedBars: 2, style: 'picked', capo: 2, tuning: [38, 45, 50, 55, 59, 64] },
    { index: 2, name: 'Keys', instrument: 'piano', notes: 1, firstBar: 1, lastBar: 1, usedBars: 1, capo: 0, tuning: [] },
  ]);
});

test('rejects anything else', async () => {
  await expect(readScore(new TextEncoder().encode('<html></html>'))).rejects.toThrow();
});
