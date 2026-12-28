// Tempo in beats per minute.

export const MIN_TEMPO = 30;
export const MAX_TEMPO = 240;

export const clampTempo = (tempo: number) => Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, Math.round(tempo)));

/** A longer pause begins a new count. */
const LONGEST_PAUSE = 2500;
const MOST_TAPS = 6;

/** Adds a tap, in milliseconds, and forgets the ones that no longer count. */
export function addTap(taps: number[], now: number): number[] {
  const last = taps.at(-1);
  return last === undefined || now - last > LONGEST_PAUSE ? [now] : [...taps, now].slice(-MOST_TAPS);
}

/** Average tempo of the taps, or undefined if there is only one. */
export function tappedTempo(taps: number[]): number | undefined {
  if (taps.length < 2) return undefined;
  return clampTempo((60_000 * (taps.length - 1)) / (taps.at(-1)! - taps[0]!));
}

export interface Beat {
  /** Seconds on the clock of the audio output. */
  time: number;
  /** Position within the bar, counted from 0. */
  index: number;
}

/** Works out when the next beats are due, one after the other. */
export class BeatClock {
  #next: Beat;

  constructor(start: number) {
    this.#next = { time: start, index: 0 };
  }

  /** All beats up to the given time that have not been returned yet. */
  until(end: number, now: number, tempo: number, beatsPerBar: number): Beat[] {
    const beats: Beat[] = [];
    // After an interruption the missed beats are not made up for.
    if (this.#next.time < now) this.#next.time = now;
    while (this.#next.time < end) {
      const index = this.#next.index % beatsPerBar;
      beats.push({ time: this.#next.time, index });
      this.#next = { time: this.#next.time + 60 / tempo, index: index + 1 };
    }
    return beats;
  }
}
