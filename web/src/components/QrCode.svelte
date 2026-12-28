<script lang="ts">
  import { encode } from 'uqr';

  let { value, label }: { value: string; label: string } = $props();

  const code = $derived(encode(value, { border: 2 }));
  const path = $derived(
    code.data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ''))).join(''),
  );
</script>

<!-- Always dark on light, because not every scanner reads inverted codes. -->
<svg viewBox="0 0 {code.size} {code.size}" role="img" aria-label={label} shape-rendering="crispEdges">
  <rect width="100%" height="100%" fill="#fff" />
  <path d={path} fill="#000" />
</svg>

<style>
  svg { width: 12rem; max-width: 100%; border-radius: 6px; }
</style>
