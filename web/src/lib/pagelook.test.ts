import { describe, expect, it } from 'vitest';
import { paperTone, skewOf, type GrayImage } from './pagelook';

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
