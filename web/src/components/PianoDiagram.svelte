<script lang="ts">
  import type { PianoKey } from '../lib/music/piano';

  let { keys, label }: { keys: PianoKey[]; label: string } = $props();

  const WIDTH = 20;
  const white = $derived(keys.filter((key) => !key.black));
  /** A black key sits on the border after the white keys below it. */
  const position = (key: PianoKey) => white.filter((w) => w.pitch < key.pitch).length * WIDTH;
</script>

<svg viewBox="-1 -1 {white.length * WIDTH + 2} 92" role="img" aria-label={label}>
  {#each white as key (key.pitch)}
    <rect class="white" x={position(key)} width={WIDTH} height="90" />
    {#if key.pressed}<circle cx={position(key) + WIDTH / 2} cy="74" r="6.5" />{/if}
  {/each}
  {#each keys.filter((k) => k.black) as key (key.pitch)}
    <rect class="black" x={position(key) - 6} width="12" height="56" />
    {#if key.pressed}<circle cx={position(key)} cy="44" r="5" />{/if}
  {/each}
</svg>

<style>
  /* A piano looks the same in the dark. */
  svg { display: block; width: 100%; max-height: 100%; }
  .white { fill: #fff; stroke: #6b7570; }
  .black { fill: #1b2420; }
  circle { fill: #e5533a; }
</style>
