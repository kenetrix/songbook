// Measures what a page of sheet music looks like, to show it straight, without
// the gray of a photo and without empty margins.

/** Below this it is no longer paper in a poor light, but a dark picture. */
const DARKEST_PAPER = 0.4;

/** Pages are hardly ever further off, and steep beams must not count as lines. */
const LARGEST_SKEW = 8;
/** Turning a page by less only blurs it. */
const SMALLEST_SKEW = 0.15;

/** Brightness of a page from 0 to 1, row by row. */
export interface GrayImage {
  tones: Float32Array;
  width: number;
  height: number;
}

function grayOf(pixels: ArrayLike<number>): Float32Array {
  return Float32Array.from({ length: pixels.length / 4 }, (_, i) =>
    (0.2126 * pixels[4 * i]! + 0.7152 * pixels[4 * i + 1]! + 0.0722 * pixels[4 * i + 2]!) / 255,
  );
}

/**
 * How bright the paper of a page is, from 0 to 1. Most of a page is paper, so
 * a high rank among the pixels meets it, without falling for a few reflections.
 */
export function paperTone(tones: Float32Array): number {
  return Math.max(DARKEST_PAPER, tones.toSorted()[Math.floor(tones.length * 0.7)] ?? 1);
}

/**
 * By how many degrees the lines of a page fall to the right, 0 if there are no
 * clear ones. Along the right direction the staff lines add up to sharp peaks,
 * in any other direction they smear into each other.
 */
export function skewOf({ tones, width, height }: GrayImage): number {
  // Only thin dark strokes count, so shadows and the edge of the table do not matter.
  const REACH = 3;
  const xs: number[] = [];
  const ys: number[] = [];
  const weights: number[] = [];
  for (let y = REACH; y < height - REACH; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const depth = Math.min(tones[i - REACH * width]!, tones[i + REACH * width]!) - tones[i]!;
      if (depth < 0.08) continue;
      xs.push(x - width / 2);
      ys.push(y);
      weights.push(depth);
    }
  }
  if (xs.length < width) return 0;

  const margin = Math.ceil((width / 2) * Math.tan((LARGEST_SKEW * Math.PI) / 180)) + 2;
  function sharpness(degrees: number): number {
    const slope = Math.tan((degrees * Math.PI) / 180);
    const rows = new Float32Array(height + 2 * margin);
    for (let i = 0; i < xs.length; i++) rows[Math.round(ys[i]! - xs[i]! * slope) + margin]! += weights[i]!;
    return rows.reduce((sum, row) => sum + row * row, 0);
  }
  function sharpest(center: number, range: number, step: number) {
    const all: { degrees: number; value: number }[] = [];
    for (let degrees = center - range; degrees <= center + range + 1e-9; degrees += step) all.push({ degrees, value: sharpness(degrees) });
    return { best: all.reduce((a, b) => (b.value > a.value ? b : a)), average: all.reduce((sum, { value }) => sum + value, 0) / all.length };
  }

  const { best, average } = sharpest(0, LARGEST_SKEW - 0.5, 0.25);
  if (best.value < 1.5 * average) return 0;
  const { degrees } = sharpest(best.degrees, 0.25, 0.05).best;
  return Math.abs(degrees) < SMALLEST_SKEW ? 0 : degrees;
}

/** Part of a page, as fractions of its width and height. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const wholePage: Box = { left: 0, top: 0, width: 1, height: 1 };

/** First and last position with more than a speck of ink. */
function extent(ink: Uint32Array, from = 0, to = ink.length): [number, number] | undefined {
  const SPECK = 2;
  const part = ink.subarray(from, to);
  const first = part.findIndex((count) => count > SPECK);
  return first < 0 ? undefined : [from + first, from + part.findLastIndex((count) => count > SPECK) + 1];
}

/** Where the music is once the page has been turned straight, without a page number. */
export function contentBox({ tones, width, height }: GrayImage, skew: number): Box {
  // Ink is darker than the paper on both sides of it, unlike a shadow or the edge of the sheet.
  const REACH = 6;
  const cos = Math.cos((skew * Math.PI) / 180);
  const sin = Math.sin((skew * Math.PI) / 180);
  const points: [number, number][] = [];
  for (let y = REACH; y < height - REACH; y++) {
    for (let x = REACH; x < width - REACH; x++) {
      const i = y * width + x;
      const upright = Math.min(tones[i - REACH * width]!, tones[i + REACH * width]!);
      const across = Math.min(tones[i - REACH]!, tones[i + REACH]!);
      if (Math.max(upright, across) - tones[i]! < 0.15) continue;
      const dx = x - width / 2;
      const dy = y - height / 2;
      const turnedX = Math.round(dx * cos + dy * sin + width / 2);
      const turnedY = Math.round(dy * cos - dx * sin + height / 2);
      if (turnedX >= 0 && turnedX < width && turnedY >= 0 && turnedY < height) points.push([turnedX, turnedY]);
    }
  }

  const columnsBetween = (top: number, bottom: number) => {
    const columns = new Uint32Array(width);
    for (const [x, y] of points) if (y >= top && y < bottom) columns[x]!++;
    return extent(columns);
  };
  const rows = new Uint32Array(height);
  for (const [, y] of points) rows[y]!++;
  const found = extent(rows);
  if (!found) return wholePage;
  let [top, bottom] = found;

  /** Something as small as a number, close to the edge of the page and far from everything else. */
  const isPageNumber = (start: number, end: number, gap: number) => {
    const columns = columnsBetween(start, end);
    return gap > 0.02 * height && end - start < 0.03 * height && (!columns || columns[1] - columns[0] < 0.06 * width);
  };
  const isEmpty = (y: number) => rows[y]! <= 2;
  /** Next row that is empty or not, seen from another one. Without one it lies just outside. */
  const next = (from: number, step: 1 | -1, empty: boolean) => {
    let y = from;
    while (y >= top && y < bottom && isEmpty(y) !== empty) y += step;
    return y;
  };
  const lastInk = next(next(bottom - 1, -1, true), -1, false);
  const lastStart = next(bottom - 1, -1, true) + 1;
  if (lastStart > 0.85 * height && isPageNumber(lastStart, bottom, lastStart - lastInk)) bottom = lastInk + 1;
  const firstEnd = next(top, 1, true);
  const firstInk = next(firstEnd, 1, false);
  if (firstEnd < 0.15 * height && isPageNumber(top, firstEnd, firstInk - firstEnd)) top = firstInk;

  const columns = columnsBetween(top, bottom);
  if (!columns) return wholePage;
  const margin = 0.015 * width;
  // A few notes alone must not become huge.
  const boxWidth = Math.min(width, Math.max(0.6 * width, columns[1] - columns[0] + 2 * margin));
  const left = Math.min(width - boxWidth, Math.max(0, (columns[0] + columns[1] - boxWidth) / 2));
  const boxTop = Math.max(0, top - margin);
  const boxBottom = Math.min(height, bottom + margin);
  return { left: left / width, top: boxTop / height, width: boxWidth / width, height: (boxBottom - boxTop) / height };
}

export interface PageLook {
  /** Brightness of the paper. */
  paper: number;
  skew: number;
  box: Box;
  /** Width divided by height of the box. */
  ratio: number;
}

/** Measures a loaded image. */
export function measurePage(image: HTMLImageElement): PageLook {
  const canvas = document.createElement('canvas');
  // Enough to tell staff lines apart, and still quick on a phone.
  const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
  const width = (canvas.width = Math.round(image.naturalWidth * scale));
  const height = (canvas.height = Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, width, height);
  const tones = grayOf(context.getImageData(0, 0, width, height).data);
  const gray = { tones, width, height };
  const skew = skewOf(gray);
  const box = contentBox(gray, skew);
  return { paper: paperTone(tones), skew, box, ratio: (box.width * width) / (box.height * height) };
}
