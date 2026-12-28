<script lang="ts">
  import { barre, type Fingering } from '../lib/music/guitar';

  interface Props {
    frets: Fingering;
    label: string;
    /** Names of the open strings, shown below them. */
    strings?: string[];
  }

  let { frets, label, strings }: Props = $props();

  const ROWS = 4;
  const GAP = 18;
  const LEFT = 26;
  const TOP = 24;
  const x = (string: number) => LEFT + string * GAP;
  const y = (fret: number) => TOP + (fret - first + 0.5) * 22;

  const pressed = $derived(frets.filter((f): f is number => f !== null && f > 0));
  /** Fret of the first row. The picture starts at the nut whenever it fits. */
  const first = $derived(Math.max(0, ...pressed) <= ROWS ? 1 : Math.min(...pressed));
  const bar = $derived(barre(frets));
</script>

<svg viewBox="0 0 132 {strings ? 136 : 122}" role="img" aria-label={label}>
  {#each { length: ROWS + 1 }, row (row)}
    <line x1={x(0)} x2={x(frets.length - 1)} y1={TOP + row * 22} y2={TOP + row * 22} class={{ nut: row === 0 && first === 1 }} />
  {/each}
  {#each frets as fret, s (s)}
    <line x1={x(s)} x2={x(s)} y1={TOP} y2={TOP + ROWS * 22} />
    {#if fret === null}
      <path class="mark" d="M{x(s) - 4} 9l8 8m0-8l-8 8" />
    {:else if fret === 0}
      <circle class="mark" cx={x(s)} cy="13" r="4.5" />
    {:else}
      <circle class="dot" cx={x(s)} cy={y(fret)} r="7" />
    {/if}
  {/each}
  {#if bar}
    <line class="bar" x1={x(bar.from)} x2={x(bar.to)} y1={y(bar.fret)} y2={y(bar.fret)} />
  {/if}
  {#each strings as name, s (s)}<text class="name" x={x(s)} y="131">{name}</text>{/each}
  {#if first > 1}<text x="13" y={y(first) + 4}>{first}</text>{/if}
</svg>

<style>
  svg { width: 100%; max-width: 8.5rem; }
  line { stroke: var(--muted); stroke-width: 1; }
  .nut { stroke: var(--ink); stroke-width: 4; }
  .mark { fill: none; stroke: var(--ink); stroke-width: 1.5; }
  .dot { fill: var(--accent); }
  .bar { stroke: var(--accent); stroke-width: 14; stroke-linecap: round; }
  text { fill: var(--ink); font-size: 13px; text-anchor: middle; }
  .name { fill: var(--muted); font-size: 13px; }
</style>
