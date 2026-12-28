import { detectPitch, median, tunerProfiles, type PitchRange, type TunableInstrument } from '../music/pitch';
import { keepScreenOn } from '../wakelock';

/** Why the microphone cannot be used. */
export type TunerError = 'denied' | 'insecure' | 'missing' | 'failed';

/** Milliseconds between two readings. */
const INTERVAL = 50;
/** Readings that are combined, so that the needle stays calm. */
const COMBINED = 5;
/** How long the last tone stays visible, in milliseconds. */
const FADE_OUT = 1500;

/** Listens to the microphone. Nothing is recorded or sent. */
export class Tuner {
  running = $state(false);
  error = $state<TunerError>();
  /** Frequency of the last tone, or undefined if it is quiet. */
  frequency = $state<number>();
  #session: AbortController | undefined;
  #instrument: TunableInstrument;

  constructor(instrument: TunableInstrument) {
    this.#instrument = instrument;
  }

  /** Has to be called by a tap, otherwise phones keep the audio off. */
  async start() {
    if (this.#session) return;
    this.error = undefined;
    const session = (this.#session = new AbortController());
    const { signal } = session;
    const context = new AudioContext();
    signal.addEventListener('abort', () => context.close().catch(() => {}));
    try {
      if (!navigator.mediaDevices) throw new DOMException('', 'SecurityError');
      // These filters are made for speech and distort tones.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const release = () => stream.getTracks().forEach((track) => track.stop());
      if (signal.aborted) return release();
      signal.addEventListener('abort', release);
      // E.g. the microphone was unplugged or taken by a call.
      stream.getAudioTracks()[0]?.addEventListener('ended', () => this.stop(), { signal });
      await context.resume();
      if (signal.aborted) return;
      const analyser = new AnalyserNode(context, { fftSize: tunerProfiles[this.#instrument].samples });
      withoutNoise(context.createMediaStreamSource(stream), tunerProfiles[this.#instrument].range).connect(analyser);
      keepScreenOn(signal);
      this.running = true;
      this.#listen(analyser, signal);
    } catch (e) {
      if (signal.aborted) return;
      this.stop();
      this.error = errorOf(e);
    }
  }

  stop() {
    this.#session?.abort();
    this.#session = undefined;
    this.running = false;
    this.frequency = undefined;
  }

  #listen(analyser: AnalyserNode, signal: AbortSignal) {
    const { range } = tunerProfiles[this.#instrument];
    const samples = new Float32Array(analyser.fftSize);
    let recent: number[] = [];
    let heard = 0;
    let previous: number | undefined;
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const found = detectPitch(samples, analyser.context.sampleRate, range);
      const now = performance.now();
      // Noise may look like a tone once, but not twice the same.
      const confirmed = recent.length > 0 || (found && previous && isSameTone(found, previous));
      previous = found;
      if (found !== undefined && confirmed) {
        heard = now;
        const last = recent.length ? median(recent) : found;
        // A new tone, unless it is only a single wrong reading.
        const isNew = !isSameTone(found, last);
        recent = isNew && isSameTone(found, recent.at(-1)!) ? [found] : [...recent, found].slice(-COMBINED);
        this.frequency = median(recent);
      } else if (now - heard > FADE_OUT) {
        recent = [];
        this.frequency = undefined;
      }
    }, INTERVAL);
    signal.addEventListener('abort', () => clearInterval(timer));
  }
}

/** Whether two readings are less than a quarter tone apart. */
const isSameTone = (a: number, b: number) => Math.abs(Math.log2(a / b)) < 1 / 24;

/** Keeps only the frequencies of the instrument, so that quiet strings stand out from the noise of the microphone. */
function withoutNoise(source: AudioNode, { lowest, highest }: PitchRange): AudioNode {
  const { context } = source;
  return [
    new BiquadFilterNode(context, { type: 'highpass', frequency: lowest }),
    new BiquadFilterNode(context, { type: 'lowpass', frequency: highest }),
    new BiquadFilterNode(context, { type: 'lowpass', frequency: highest }),
  ].reduce<AudioNode>((node, filter) => node.connect(filter), source);
}

function errorOf(error: unknown): TunerError {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return 'denied';
  if (name === 'SecurityError') return 'insecure';
  if (name === 'NotFoundError') return 'missing';
  console.error(error);
  return 'failed';
}
