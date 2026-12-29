import { expect, test } from 'vitest';
import { decodeText, readTextSong } from './textfile';

test('reads ChordPro directives into fields', () => {
  const song = readTextSong('{title: Probe}\r\n{artist:Niemand}\r\n{key: Am}\r\n{capo: 2}\r\n{tempo: 96.4}\r\n\r\n{soc}\r\n[Am]La la\r\n{eoc}');
  expect(song).toEqual({ title: 'Probe', artist: 'Niemand', key: 'Am', capo: 2, tempo: 96, kind: 'chords', content: '{soc}\n[Am]La la\n{eoc}' });
});

test('recognizes tablature', () => {
  expect(readTextSong('e|--0--2--|\nB|--1--3--|').kind).toBe('tab');
  expect(readTextSong('e|--0--2--|\n\nAm   C\nLa   la').kind).toBe('chords');
});

test('recognizes lyrics without chords', () => {
  expect(readTextSong('La la la\nLa la').kind).toBe('lyrics');
  expect(readTextSong('Am G C').kind).toBe('chords');
});

test('decodes old encodings and leaves other files alone', () => {
  expect(decodeText(new Uint8Array([0x46, 0xfc, 0x72]))).toBe('Für');
  expect(decodeText(new TextEncoder().encode('<?xml version="1.0"?>'))).toBeUndefined();
  expect(decodeText(new Uint8Array([24, 70, 73]))).toBeUndefined();
});
