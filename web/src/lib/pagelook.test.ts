import { describe, expect, it } from 'vitest';
import { contentBox, paperTone, skewOf, type GrayImage } from './pagelook';

const page = (...grays: number[]) => Float32Array.from(grays, (gray) => gray / 255);

describe('paperTone', () => {
  it('finds white paper between the notes', () => {
    expect(paperTone(page(0, 40, 255, 255, 255, 255, 255, 255, 255, 255))).toBeCloseTo(1);
  });

  it('finds the gray paper of a photo despite a reflection', () => {
    expect(paperTone(page(30, 60, 178, 178, 178, 178, 178, 178, 178, 255))).toBeCloseTo(0.7, 1);
  });

  it('does not turn a dark picture into paper', () => {
    expect(paperTone(page(10, 10, 10, 10))).toBeCloseTo(0.4);
  });
});

/** Six staves in a poor light, falling to the right by some degrees. */
function staves(degrees: number): GrayImage {
  const [width, height] = [500, 700];
  const slope = Math.tan((degrees * Math.PI) / 180);
  const tones = Float32Array.from({ length: width * height }, (_, i) => {
    const x = i % width;
    const y = Math.floor(i / width) - (x - width / 2) * slope;
    const inStaff = y > 60 && y < 660 && y % 100 < 45;
    const line = inStaff && x > 40 && x < 460 ? Math.max(0, 1 - Math.abs((y % 10) - 5)) : 0;
    const light = 0.9 - (0.4 * i) / (width * height);
    return light * (1 - 0.8 * line);
  });
  return { tones, width, height };
}

describe('skewOf', () => {
  it.each([-5, -1.3, 0.6, 3, 7])('finds staves that are off by %f degrees', (degrees) => {
    expect(Math.abs(skewOf(staves(degrees)) - degrees)).toBeLessThan(0.1);
  });

  it('leaves straight pages alone', () => {
    expect(skewOf(staves(0))).toBe(0);
  });

  it('leaves pages without lines alone', () => {
    const { width, height } = staves(0);
    expect(skewOf({ tones: new Float32Array(width * height).fill(0.9), width, height })).toBe(0);
    let seed = 1;
    const noise = Float32Array.from({ length: width * height }, () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647);
    expect(skewOf({ tones: noise, width, height })).toBe(0);
  });
});

describe('contentBox', () => {
  /** Draws a filled rectangle. */
  function mark(image: GrayImage, left: number, top: number, width: number, height: number): GrayImage {
    for (let y = top; y < top + height; y++) image.tones.fill(0.1, y * image.width + left, y * image.width + left + width);
    return image;
  }
  /** One staff in the upper part of an otherwise empty page. */
  function halfEmpty(): GrayImage {
    const page = { tones: new Float32Array(500 * 700).fill(0.95), width: 500, height: 700 };
    for (let line = 0; line < 5; line++) mark(page, 50, 100 + 10 * line, 400, 1);
    return page;
  }
  const edges = ({ left, top, width, height }: ReturnType<typeof contentBox>) =>
    [left * 500, top * 700, (left + width) * 500, (top + height) * 700].map(Math.round);

  it('leaves out empty margins', () => {
    const [left, top, right, bottom] = edges(contentBox(halfEmpty(), 0));
    expect(left).toBeGreaterThan(35);
    expect(left).toBeLessThanOrEqual(50);
    expect(right).toBeGreaterThanOrEqual(450);
    expect(right).toBeLessThan(465);
    expect(top).toBeGreaterThan(85);
    expect(bottom).toBeLessThan(155);
  });

  it('leaves out page numbers, but no other text', () => {
    const bare = edges(contentBox(halfEmpty(), 0));
    expect(edges(contentBox(mark(halfEmpty(), 245, 660, 4, 10), 0))).toEqual(bare);
    expect(edges(contentBox(mark(halfEmpty(), 440, 30, 4, 10), 0))).toEqual(bare);
    expect(edges(contentBox(mark(halfEmpty(), 150, 660, 200, 3), 0))[3]).toBeGreaterThan(660);
  });

  it('keeps all of a crooked page', () => {
    const { left, width, top, height } = contentBox(staves(3), 3);
    expect(left * 500).toBeLessThanOrEqual(42);
    expect((left + width) * 500).toBeGreaterThanOrEqual(458);
    expect(top * 700).toBeLessThan(110);
    expect((top + height) * 700).toBeGreaterThan(640);
  });

  it('keeps an empty page', () => {
    expect(contentBox({ tones: new Float32Array(500 * 700).fill(1), width: 500, height: 700 }, 0)).toEqual({ left: 0, top: 0, width: 1, height: 1 });
  });
});
