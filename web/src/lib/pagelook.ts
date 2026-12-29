// Measures what a page of sheet music looks like, to show it straight and
// without the gray of a photo.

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

/** Measures a loaded image. */
export function measurePage(image: HTMLImageElement): { paper: number; skew: number } {
  const canvas = document.createElement('canvas');
  // Enough to tell staff lines apart, and still quick on a phone.
  const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
  const width = (canvas.width = Math.round(image.naturalWidth * scale));
  const height = (canvas.height = Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0, width, height);
  const tones = grayOf(context.getImageData(0, 0, width, height).data);
  return { paper: paperTone(tones), skew: skewOf({ tones, width, height }) };
}
