import { BeatClock, addTap, clampTempo, tappedTempo, type Beat } from '../music/tempo';
import { keepScreenOn } from '../wakelock';

const STORAGE_KEY = 'metronome';
export const barLengths = [2, 3, 4, 5, 6];
/** How often the next beats are planned, in milliseconds. */
const INTERVAL = 25;
/** How far ahead, in seconds. Timers in the background only run once a second. */
const AHEAD = 0.1;
const AHEAD_IN_BACKGROUND = 1.5;

function stored(): { tempo: number; beatsPerBar: number } {
  try {
    const { tempo, beatsPerBar } = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    return {
      tempo: Number.isFinite(tempo) ? clampTempo(tempo) : 100,
      beatsPerBar: barLengths.includes(beatsPerBar) ? beatsPerBar : 4,
    };
  } catch {
    return { tempo: 100, beatsPerBar: 4 };
  }
}

/**
 * Clicks are planned on the clock of the audio output, because timers are far
 * too inaccurate for a steady beat.
 */
export class Metronome {
  running = $state(false);
  tempo = $state(stored().tempo);
  beatsPerBar = $state(stored().beatsPerBar);
  /** Beat that sounds right now, counted from 0. */
  beat = $state<number>();
  /** Beats since the start. */
  count = $state(0);
  #session: AbortController | undefined;
  #taps: number[] = [];

  toggle() {
    if (this.#session) this.stop();
    else this.#start();
  }

  stop() {
    this.#session?.abort();
    this.#session = undefined;
    this.running = false;
    this.beat = undefined;
    this.count = 0;
  }

  setTempo(tempo: number) {
    this.tempo = clampTempo(tempo);
    this.#store();
  }

  setBeatsPerBar(beats: number) {
    this.beatsPerBar = beats;
    this.#store();
  }

  /** Sets the tempo by tapping along. */
  tap() {
    this.#taps = addTap(this.#taps, performance.now());
    const tempo = tappedTempo(this.#taps);
    if (tempo) this.setTempo(tempo);
  }

  #store() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ tempo: this.tempo, beatsPerBar: this.beatsPerBar }));
  }

  #start() {
    this.running = true;
    this.#session = new AbortController();
    const { signal } = this.#session;
    const context = new AudioContext();
    context.resume().catch(() => {});
    const clock = new BeatClock(context.currentTime + 0.05);
    const plan = () => {
      const now = context.currentTime;
      const ahead = document.hidden ? AHEAD_IN_BACKGROUND : AHEAD;
      for (const beat of clock.until(now + ahead, now, this.tempo, this.beatsPerBar)) {
        click(context, beat);
        setTimeout(() => {
          if (signal.aborted) return;
          this.beat = beat.index;
          this.count++;
        }, (beat.time - now) * 1000);
      }
    };
    plan();
    const timer = setInterval(plan, INTERVAL);
    document.addEventListener('visibilitychange', plan, { signal });
    keepScreenOn(signal);
    signal.addEventListener('abort', () => {
      clearInterval(timer);
      context.close().catch(() => {});
    });
  }
}

/** A short tone, higher on the first beat of the bar. */
function click(context: AudioContext, { time, index }: Beat) {
  const LENGTH = 0.05;
  const tone = new OscillatorNode(context, { frequency: index === 0 ? 1600 : 1000 });
  const volume = new GainNode(context, { gain: 0 });
  volume.gain.setValueAtTime(index === 0 ? 1 : 0.6, time);
  volume.gain.exponentialRampToValueAtTime(0.001, time + LENGTH);
  tone.connect(volume).connect(context.destination);
  tone.start(time);
  tone.stop(time + LENGTH);
}
