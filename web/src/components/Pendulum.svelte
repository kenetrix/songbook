<script lang="ts">
  import { MAX_TEMPO, MIN_TEMPO } from '../lib/music/tempo';

  interface Props {
    tempo: number;
    /** Goes up by one with every beat, 0 while it stands still. */
    count: number;
    /** Whether the current beat is the first of its bar. */
    accent: boolean;
  }

  /** A mechanical metronome. The arm turns around on every beat. */
  let { tempo, count, accent }: Props = $props();

  const SWING = 28;
  let arm: SVGGElement;

  /** As on a real one, the weight sits higher for a slow tempo. */
  const weight = $derived(38 + ((tempo - MIN_TEMPO) / (MAX_TEMPO - MIN_TEMPO)) * 92);

  $effect(() => {
    if (!count || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const side = count % 2 ? 1 : -1;
    const swing = arm.animate(
      [{ transform: `rotate(${-side * SWING}deg)` }, { transform: `rotate(${side * SWING}deg)` }],
      // The curve of a pendulum: slow at both ends.
      { duration: 60_000 / tempo, easing: 'cubic-bezier(0.37, 0, 0.63, 1)', fill: 'forwards' },
    );
    return () => swing.cancel();
  });
</script>

<svg viewBox="0 0 320 210" aria-hidden="true">
  <path class="body" d="M132 18h56l34 184H98Z" />
  {#each { length: 7 }, i (i)}
    <line class="mark" x1={i % 2 ? 153 : 149} x2={i % 2 ? 167 : 171} y1={42 + i * 16} y2={42 + i * 16} />
  {/each}
  <g class="arm" bind:this={arm}>
    <line class="rod" x1="160" y1="178" x2="160" y2="12" />
    <path class={['weight', { accent }]} d="M144 {weight}h32l-6 24h-20Z" />
  </g>
  <path class="base" d="M103 176h114l5 26H98Z" />
  <circle class="pivot" cx="160" cy="178" r="6" />
</svg>

<style>
  svg { display: block; width: 100%; max-width: 20rem; margin: 0 auto; }
  path, line { stroke-linejoin: round; stroke-linecap: round; }
  .body { fill: none; stroke: var(--line); stroke-width: 3; }
  .base { fill: var(--raised); stroke: var(--line); stroke-width: 3; }
  .mark { stroke: var(--line); stroke-width: 2; }
  .arm { transform-origin: 160px 178px; }
  .rod { stroke: var(--ink); stroke-width: 4; }
  .weight { fill: var(--muted); }
  .accent { fill: var(--accent); }
  .pivot { fill: var(--ink); }
</style>
