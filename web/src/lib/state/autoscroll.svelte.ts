import { keepScreenOn } from '../wakelock';

/** Pixels per second for each step of speed, at normal font size. */
const PIXELS_PER_STEP = 3;
/** A longer pause means the page was in the background. */
const LONGEST_FRAME = 100;

/**
 * Scrolls the page slowly while playing. The user can scroll at any time, it
 * goes on from there. Stops at the end of the page.
 */
export class AutoScroll {
  running = $state(false);
  #speed: () => number;
  #cleanup: AbortController | undefined;

  /** The function returns the speed step times the font scale. */
  constructor(speed: () => number) {
    this.#speed = speed;
  }

  toggle() {
    if (this.running) this.stop();
    else this.#start();
  }

  stop() {
    this.running = false;
    this.#cleanup?.abort();
    this.#cleanup = undefined;
  }

  #start() {
    this.running = true;
    this.#cleanup = new AbortController();
    const { signal } = this.#cleanup;
    keepScreenOn(signal);

    let touching = false;
    const touch = (e: TouchEvent) => (touching = e.touches.length > 0);
    for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) {
      addEventListener(type, touch, { signal, passive: true });
    }

    const end = () => document.documentElement.scrollHeight - innerHeight;
    if (scrollY >= end() - 1) scrollTo(0, 0);
    // The browser may round the position, so the exact one is kept here.
    let position = scrollY;
    let last = performance.now();
    const step = (now: number) => {
      if (signal.aborted) return;
      const elapsed = Math.min(Math.max(now - last, 0), LONGEST_FRAME);
      last = now;
      if (Math.abs(scrollY - position) > 2) position = scrollY;
      if (!touching) {
        position += (this.#speed() * PIXELS_PER_STEP * elapsed) / 1000;
        if (position >= end()) {
          scrollTo(0, end());
          this.stop();
          return;
        }
        scrollTo(0, position);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
