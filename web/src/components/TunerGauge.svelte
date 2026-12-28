<script lang="ts">
  interface Props {
    /** Name of the note, empty if there is none. */
    note: string;
    /** Deviation in cents, undefined if it is quiet. */
    cents?: number;
    /** Deviation that still counts as in tune. */
    inTune: number;
  }

  /** Round scale around the note. The text next to it says the same in words. */
  let { note, cents, inTune }: Props = $props();

  const RANGE = 50;
  const CENTER = { x: 160, y: 160 };
  const RADIUS = 132;

  /** Point on the scale. The whole range covers 150 degrees. */
  function point(value: number, radius: number) {
    const angle = ((value / RANGE) * 75 * Math.PI) / 180;
    return { x: CENTER.x + radius * Math.sin(angle), y: CENTER.y - radius * Math.cos(angle) };
  }
  function arc(from: number, to: number, radius: number) {
    const [a, b] = [point(Math.min(from, to), radius), point(Math.max(from, to), radius)];
    return `M${a.x} ${a.y}A${radius} ${radius} 0 0 1 ${b.x} ${b.y}`;
  }

  const ticks = Array.from({ length: 21 }, (_, i) => {
    const value = (i - 10) * 5;
    const major = value % 25 === 0;
    return { value, major, outer: point(value, RADIUS - 13), inner: point(value, RADIUS - (major ? 27 : 20)) };
  });

  const shown = $derived(cents === undefined ? undefined : Math.max(-RANGE, Math.min(RANGE, cents)));
  const angle = $derived(((shown ?? 0) / RANGE) * 75);
</script>

<svg viewBox="0 0 320 190" aria-hidden="true">
  <path class="track" d={arc(-RANGE, RANGE, RADIUS)} />
  <path class="zone" d={arc(-inTune, inTune, RADIUS)} />
  {#each ticks as { value, major, outer, inner } (value)}
    <line class={{ major }} x1={outer.x} y1={outer.y} x2={inner.x} y2={inner.y} />
  {/each}
  <text class="side" x="22" y="172">♭</text>
  <text class="side" x="298" y="172">♯</text>
  {#if shown !== undefined}
    <g class="pointer" style:transform="rotate({angle}deg)">
      <path d="M151 12h18l-6 42h-6z" />
    </g>
  {/if}
  <text class="note" x={CENTER.x} y="150">{note || '–'}</text>
</svg>

<style>
  svg { display: block; width: 100%; max-width: 24rem; max-height: var(--gauge-height); margin: 0 auto; }
  path, line { fill: none; stroke-linecap: round; }
  .track { stroke: var(--line); stroke-width: 14; }
  .zone { stroke: var(--good); stroke-width: 14; stroke-linecap: butt; }
  line { stroke: var(--line); stroke-width: 2; }
  .major { stroke: var(--muted); stroke-width: 3; }
  text { text-anchor: middle; fill: currentColor; transition: fill 0.15s; }
  .side { fill: var(--muted); font-size: 24px; }
  .note { font-size: 84px; font-weight: 700; }
  .pointer { transform-origin: 160px 160px; transition: transform 0.12s ease-out; }
  .pointer path { fill: currentColor; stroke: var(--raised); stroke-width: 3; stroke-linejoin: round; }
</style>
