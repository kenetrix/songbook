// Helps the notation library with MusicXML files.

const decoder = new TextDecoder();

/** Whether the file is a ZIP archive, as compressed MusicXML and new Guitar Pro files are. */
const isZip = (data: Uint8Array) => data[0] === 0x50 && data[1] === 0x4b;

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Reads the first music file from a compressed MusicXML archive. */
async function unzipMusic(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array | undefined> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  // The directory is found from the end, where only a comment may follow.
  let end = data.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return undefined;
  let entry = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const method = view.getUint16(entry + 10, true);
    const size = view.getUint32(entry + 20, true);
    const nameLength = view.getUint16(entry + 28, true);
    const name = decoder.decode(data.subarray(entry + 46, entry + 46 + nameLength));
    if (/\.(?:music)?xml$/i.test(name) && !name.startsWith('META-INF/')) {
      const local = view.getUint32(entry + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const content = data.subarray(start, start + size);
      return method === 0 ? content : inflate(content);
    }
    entry += 46 + nameLength + view.getUint16(entry + 30, true) + view.getUint16(entry + 32, true);
  }
  return undefined;
}

/**
 * Marks syllables that go on with a hyphen, because the notation library would
 * otherwise lose which ones belong to one word. Other files stay as they are.
 */
export async function markSyllables(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const xml = isZip(data) ? await unzipMusic(data).catch(() => undefined) : data;
  if (!xml) return data;
  const text = decoder.decode(xml);
  if (!text.includes('<score-partwise')) return data;
  const marked = text.replace(/(<syllabic>\s*(?:begin|middle)\s*<\/syllabic>\s*<text[^>]*>[^<]*?)-?(<\/text>)/g, '$1-$2');
  return new TextEncoder().encode(marked);
}

const KINDS: [RegExp, string][] = [
  [/[○°]/, 'dim'],
  [/[⍉ø]7?/, 'm7b5'],
  [/7M/, 'maj7'],
  [/mMaj$/, 'mMaj7'],
  [/maj6$/, '6'],
];

/** Writes a chord name from a file the way it is usual in song sheets. */
export function usualChordName(name: string): string {
  return KINDS.reduce((result, [pattern, usual]) => result.replace(pattern, usual), name.trim());
}
