// Reads songs from text files, with or without ChordPro directives.
import type { Kind } from '../api/types';
import { inlineChords } from './arrange';
import { isTabLine } from './chords';
import { parseSheet } from './sheet';

export interface TextSong {
  title: string;
  artist: string;
  key: string;
  tempo: number;
  capo: number;
  kind: Extract<Kind, 'lyrics' | 'chords' | 'tab'>;
  content: string;
}

/** Decodes a text file. Undefined if it is something else. */
export function decodeText(data: Uint8Array): string | undefined {
  if (!data.length || data.some((byte) => byte < 9 || (byte > 13 && byte < 32))) return undefined;
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    text = new TextDecoder('windows-1252').decode(data); // Old files from Windows
  }
  return text.trimStart().startsWith('<') ? undefined : text;
}

/** Directives that go into fields of their own. */
const FIELDS: Record<string, 'title' | 'artist' | 'key' | 'tempo' | 'capo'> = {
  title: 'title', t: 'title', artist: 'artist', subtitle: 'artist', st: 'artist', key: 'key', tempo: 'tempo', capo: 'capo',
};

const wholeNumber = (text: string | undefined, max: number) => Math.min(max, Math.round(Number.parseFloat(text ?? '')) || 0);

export function readTextSong(text: string): TextSong {
  const found: Partial<Record<(typeof FIELDS)[string], string>> = {};
  const lines = text.replaceAll('\r\n', '\n').replaceAll('\r', '\n').split('\n').filter((line) => {
    const [, name, value] = /^\s*\{\s*(\w+)\s*:\s*(.*?)\s*\}\s*$/.exec(line) ?? [];
    const field = name && FIELDS[name.toLowerCase()];
    if (!field) return true;
    found[field] ||= value;
    return false;
  });
  const content = lines.join('\n').replace(/^\s*\n/, '').trimEnd();
  const hasTab = content.split('\n').some(isTabLine);
  const chordLines = parseSheet(content).filter((line) => line.type === 'lyrics' && line.hasChords);
  const hasChordsWithText = chordLines.some((line) => line.type === 'lyrics' && line.hasText);
  const kind = hasTab && !hasChordsWithText ? 'tab' : chordLines.length ? 'chords' : 'lyrics';
  return {
    title: found.title ?? '',
    artist: found.artist ?? '',
    key: found.key ?? '',
    tempo: Math.max(0, wholeNumber(found.tempo, 400)),
    capo: Math.max(0, wholeNumber(found.capo, 12)),
    kind,
    content: kind === 'chords' ? inlineChords(content) : content,
  };
}
