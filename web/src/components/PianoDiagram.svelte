<script lang="ts">
  import type { PianoKey } from '../lib/music/piano';

  interface Props {
    keys: PianoKey[];
    label: string;
    /** Height divided by width, to fill a given place. Otherwise the keys have their usual length. */
    ratio?: number;
  }

  let { keys, label, ratio }: Props = $props();

  const WIDTH = 20;
  const white = $derived(keys.filter((key) => !key.black));
  const length = $derived(ratio ? (white.length * WIDTH + 2) * ratio - 2 : 90);
  /** A black key sits on the border after the white keys below it. */
  const position = (key: PianoKey) => white.filter((w) => w.pitch < key.pitch).length * WIDTH;
</script>

<svg viewBox="-1 -1 {white.length * WIDTH + 2} {length + 2}" role="img" aria-label={label}>
  {#each white as key (key.pitch)}
    <rect class="white" x={position(key)} width={WIDTH} height={length} />
    {#if key.pressed}<circle cx={position(key) + WIDTH / 2} cy={length - 16} r="6.5" />{/if}
  {/each}
  {#each keys.filter((k) => k.black) as key (key.pitch)}
    <rect class="black" x={position(key) - 6} width="12" height={length * 0.62} />
    {#if key.pressed}<circle cx={position(key)} cy={length * 0.62 - 12} r="5" />{/if}
  {/each}
</svg>

<style>
  /* A piano looks the same in the dark. */
  svg { display: block; width: 100%; max-height: 100%; }
  .white { fill: #fff; stroke: #66656a; }
  .black { fill: #3b3b3e; }
  circle { fill: #e06a10; }
</style>
