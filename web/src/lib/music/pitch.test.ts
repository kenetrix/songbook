import { describe, expect, it } from 'vitest';
import { centsFrom, detectPitch, frequencyOf, median, nearestPitch, pitchName, tunableInstruments, tunerProfiles, tunings } from './pitch';

/** A tone with overtones, similar to a plucked string. */
function tone(frequency: number, sampleRate: number, overtones = [1, 0.8, 0.5, 0.3], level = 0.1, length = 4096): Float32Array {
  return Float32Array.from({ length }, (_, i) =>
    overtones.reduce((sum, volume, n) => sum + level * volume * Math.sin((2 * Math.PI * frequency * (n + 1) * i) / sampleRate + n), 0),
  );
}

describe('detectPitch', () => {
  const { range } = tunerProfiles.guitar;

  it.each(tunableInstruments.flatMap((name) => [44_100, 48_000].map((rate) => [name, rate] as const)))(
    'hits every tone of the %s at %i Hz',
    (name, sampleRate) => {
      const profile = tunerProfiles[name];
      const strings = new Set(profile.tunings.flatMap((tuning) => tunings[tuning] as number[]));
      if (name === 'piano') for (let pitch = 21; pitch <= 96; pitch++) strings.add(pitch);
      for (const pitch of strings) {
        for (const offset of [-30, 0, 12]) {
          const frequency = frequencyOf(pitch) * 2 ** (offset / 1200);
          const samples = tone(frequency, sampleRate, undefined, undefined, profile.samples);
          const found = detectPitch(samples, sampleRate, profile.range);
          expect(Math.abs(centsFrom(pitch, found!) - offset), `${pitch} ${offset}`).toBeLessThan(3);
        }
      }
    },
  );

  it('finds the low E although its overtones are louder', () => {
    const found = detectPitch(tone(82.41, 48_000, [0.2, 1, 0.9, 0.4]), 48_000, range)!;
    expect(found).toBeCloseTo(82.41, 0);
  });

  it.each(tunings.standard)('finds the quiet string %i of an electric guitar without an amplifier', (pitch) => {
    let seed = 1;
    const samples = tone(frequencyOf(pitch), 48_000, [0.3, 1, 0.8, 0.5], 0.0005, 8192)
      .map((value) => value + ((seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647 - 0.5) * 0.0004);
    expect(Math.abs(centsFrom(pitch, detectPitch(samples, 48_000, range)!))).toBeLessThan(5);
  });

  it('ignores silence and noise', () => {
    expect(detectPitch(new Float32Array(4096), 48_000, range)).toBeUndefined();
    expect(detectPitch(tone(110, 48_000, [1], 0.0001), 48_000, range)).toBeUndefined();
    let seed = 1;
    const noise = Float32Array.from({ length: 4096 }, () => ((seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647 - 0.5) * 0.5);
    expect(detectPitch(noise, 48_000, range)).toBeUndefined();
  });
});

describe('notes', () => {
  it('names pitches', () => expect(tunings.standard.map(pitchName).join(' ')).toBe('E A D G B E'));
  it('finds the nearest note or string', () => {
    expect(nearestPitch(440)).toBe(69);
    expect(nearestPitch(100)).toBe(43);
    expect(nearestPitch(100, tunings.standard)).toBe(45);
  });
  it('is not misled by one wrong reading', () => expect(median([110, 110.2, 220, 109.9, 110.1])).toBe(110.1));
});
