<script lang="ts">
  import { t } from '../lib/i18n';
  import { pitchName } from '../lib/music/pitch';

  interface Props {
    /** Pitches of the open strings, the lowest first. */
    strings: number[];
    /** String chosen by hand. */
    chosen?: number;
    /** Pitch that is being tuned. */
    target?: number;
    /** Pitches that have been in tune. */
    tuned: number[];
  }

  /** The strings of a guitar or bass. The one that sounds is moving. */
  let { strings, chosen = $bindable(), target, tuned }: Props = $props();

  /** Low strings are thicker. */
  const thickness = (pitch: number) => Math.max(1.25, 8 - (pitch - 23) * 0.165);
  const isDone = (pitch: number) => tuned.includes(pitch);
</script>

<div class="strings" role="group" aria-label={t.tuner.strings} style:--count={strings.length}>
  {#each strings as pitch, i (i)}
    <button
      type="button" class={{ sounding: pitch === target, done: isDone(pitch) }} aria-pressed={chosen === i}
      aria-label={t.tuner.string(strings.length - i, pitchName(pitch), isDone(pitch))}
      onclick={() => (chosen = chosen === i ? undefined : i)}
    >
      <span class="peg">{pitchName(pitch)}{#if isDone(pitch)}<span class="check">✓</span>{/if}</span>
      <span class="string" style:width="{thickness(pitch)}px"></span>
    </button>
  {/each}
</div>

<style>
  .strings { display: grid; grid-template-columns: repeat(var(--count), 1fr); height: 100%; }
  button { display: grid; grid-template-rows: auto 1fr; justify-items: center; padding: 0; border: 0; background: none; cursor: pointer; }
  .peg {
    position: relative; display: grid; place-items: center; width: 2.75rem; height: 2.75rem;
    border: 2px solid var(--line); border-radius: 50%; background: var(--raised); font-weight: 600;
  }
  .string { background: var(--muted); }
  .check {
    position: absolute; top: -0.375rem; right: -0.375rem; width: 1.125rem; border-radius: 50%;
    background: var(--good); color: var(--paper); font-size: 0.75rem; line-height: 1.125rem;
  }
  .done .peg { border-color: var(--good); }
  .done .string { background: var(--good); }
  .sounding .peg { border-color: var(--ink); }
  .sounding .string { background: var(--ink); animation: vibrate 0.08s linear infinite alternate; }
  [aria-pressed='true'] .peg { background: var(--marker); color: var(--on-marker); border-color: var(--accent); }
  @keyframes vibrate { from { transform: translateX(-1.5px); } to { transform: translateX(1.5px); } }
  @media (prefers-reduced-motion: reduce) { .sounding .string { animation: none; } }
</style>
