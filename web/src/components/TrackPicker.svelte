<script lang="ts">
  import { t } from '../lib/i18n';
  import type { Version } from '../lib/labels';

  /** Chooses one of several tracks of a version by the position of its arrangement. */
  let { version, selected = $bindable() }: { version: Version; selected: number } = $props();
</script>

{#if version.tracks.length > 1}
  <label>
    {t.song.trackOf(version.type)}
    <select class="tracks" bind:value={selected}>
      {#each version.tracks as { index, label } (index)}<option value={index}>{label}</option>{/each}
    </select>
  </label>
{/if}

<style>
  label { display: flex; align-items: center; gap: 0.75rem; max-width: 24rem; margin-top: 0.75rem; }
  select { flex: 1; min-width: 0; font-size: 1rem; color: var(--ink); }
</style>
