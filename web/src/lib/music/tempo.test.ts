import { describe, expect, it } from 'vitest';
import { BeatClock, addTap, clampTempo, tappedTempo } from './tempo';

describe('tapping', () => {
  const tap = (...times: number[]) => tappedTempo(times.reduce(addTap, [] as number[]));
  it('averages the taps', () => expect(tap(0, 510, 990, 1500)).toBe(120));
  it('needs two taps', () => expect(tap(0)).toBeUndefined());
  it('starts over after a pause', () => expect(tap(0, 500, 9000, 10_000)).toBe(60));
  it('stays within the limits', () => {
    expect(tap(0, 10)).toBe(240);
    expect(clampTempo(1)).toBe(30);
  });
});

describe('BeatClock', () => {
  it('returns every beat once and counts the bar', () => {
    const clock = new BeatClock(1);
    expect(clock.until(1.1, 0.9, 120, 3)).toEqual([{ time: 1, index: 0 }]);
    expect(clock.until(1.2, 1, 120, 3)).toEqual([]);
    expect(clock.until(3.1, 1.4, 120, 3).map((beat) => [beat.time, beat.index])).toEqual([[1.5, 1], [2, 2], [2.5, 0], [3, 1]]);
  });

  it('follows changes of tempo and bar', () => {
    const clock = new BeatClock(0);
    clock.until(0.1, 0, 60, 4);
    expect(clock.until(1.6, 0.9, 120, 4)).toEqual([{ time: 1, index: 1 }, { time: 1.5, index: 2 }]);
    expect(clock.until(2.1, 1.9, 120, 2)).toEqual([{ time: 2, index: 1 }]);
  });

  it('does not make up for missed beats', () => {
    const clock = new BeatClock(0);
    clock.until(0.1, 0, 60, 4);
    expect(clock.until(30.1, 30, 60, 4)).toEqual([{ time: 30, index: 1 }]);
  });
});
