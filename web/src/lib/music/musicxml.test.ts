import { expect, test } from 'vitest';
import { usualChordName } from './musicxml';
import { readScore } from './score';

type Note = [step: string, duration: number, chord?: string, ...lyrics: [syllabic: string, text: string][]];

/** Writes a small MusicXML file. The melody was made up for this test. */
function musicXml(bars: Note[][]): string {
  const measures = bars.map((notes, i) => {
    const content = notes.map(([step, duration, chord, ...lyrics]) => {
      const [, root, kind] = /^([A-G])(.*)$/.exec(chord ?? '') ?? [];
      const harmony = root ? `<harmony><root><root-step>${root}</root-step></root><kind>${kind}</kind></harmony>` : '';
      const text = lyrics.map(([syllabic, t], n) => `<lyric number="${n + 1}"><syllabic>${syllabic}</syllabic><text>${t}</text></lyric>`);
      return `${harmony}<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>${duration}</duration>${text.join('')}</note>`;
    });
    const attributes = i ? '' : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>';
    return `<measure number="${i + 1}">${attributes}${content.join('')}</measure>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>Probe</work-title></work>
    <part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list>
    <part id="P1">${measures.join('')}</part></score-partwise>`;
}

const lead = musicXml([
  [['C', 1, 'Cmajor', ['begin', 'Mor'], ['begin', 'A']], ['D', 1, undefined, ['end', 'gen'], ['end', 'bend']], ['E', 2, 'Aminor', ['single', 'kommt'], ['single', 'geht']]],
  [['F', 2, 'Bdiminished', ['single', 'bald'], ['single', 'nun']], ['G', 2, 'Gdominant']],
]);

/** Packs a file like a compressed MusicXML archive, without compression. */
function zip(name: string, text: string): Uint8Array<ArrayBuffer> {
  const encode = (value: string) => new TextEncoder().encode(value);
  const [path, content] = [encode(name), encode(text)];
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true);
  local.setUint32(18, content.length, true);
  local.setUint32(22, content.length, true);
  local.setUint16(26, path.length, true);
  const entry = new DataView(new ArrayBuffer(46));
  entry.setUint32(0, 0x02014b50, true);
  entry.setUint32(20, content.length, true);
  entry.setUint32(24, content.length, true);
  entry.setUint16(28, path.length, true);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, 1, true);
  end.setUint16(10, 1, true);
  end.setUint32(12, 46 + path.length, true);
  end.setUint32(16, 30 + path.length + content.length, true);
  const parts = [local, path, content, entry, path, end].map((part) =>
    part instanceof DataView ? new Uint8Array(part.buffer) : part,
  );
  return new Uint8Array(parts.flatMap((part) => [...part]));
}

const expected = ['[Strophe 1]', 'C      Am    Bdim G7', 'Morgen kommt bald', '', '[Strophe 2]', 'C     Am   Bdim G7', 'Abend geht nun'];

test.each([
  ['plain', new TextEncoder().encode(lead)],
  ['compressed', zip('song.musicxml', lead)],
])('reads chords and verses from a %s file', async (_, data) => {
  const info = await readScore(data as Uint8Array<ArrayBuffer>);
  expect(info).toMatchObject({ title: 'Probe', melody: 0 });
  expect(info.tracks).toMatchObject([{ name: 'Voice', instrument: 'piano', notes: 5 }]);
  expect(info.lyrics.split('\n')).toEqual(expected);
});

test('writes chord names as usual', () => {
  expect(['F#○', 'B⍉', 'C7M', 'Am7', 'Dmaj6'].map(usualChordName)).toEqual(['F#dim', 'Bm7b5', 'Cmaj7', 'Am7', 'D6']);
});
