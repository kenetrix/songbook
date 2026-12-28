<script lang="ts">
  import type { Arrangement } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { versionsOf, type Version } from '../lib/labels';

  interface Props {
    arrangements: Arrangement[];
    /** Position of the shown arrangement. */
    selected: number;
  }

  /** Chooses a version of a song and the track, if it has several. */
  let { arrangements, selected = $bindable() }: Props = $props();

  const versions = $derived(versionsOf(arrangements));
  const has = ({ tracks }: Version, position: number | undefined) => tracks.some(({ index }) => index === position);
  const current = $derived(versions.find((version) => has(version, selected)));
  /** The track last shown of each version, by its label. */
  const lastTracks: Record<string, number> = {};

  function show(version: Version) {
    if (current) lastTracks[current.label] = selected;
    const last = lastTracks[version.label];
    selected = last !== undefined && has(version, last) ? last : version.tracks[0]!.index;
  }
</script>

{#if versions.length > 1}
  <div class="choices" role="group" aria-label={t.song.arrangements}>
    {#each versions as version (version.label)}
      <button type="button" class="button" aria-pressed={version === current} onclick={() => show(version)}>{version.label}</button>
    {/each}
  </div>
{/if}
{#if current && current.tracks.length > 1}
  <label>
    {t.song.track}
    <select bind:value={selected}>
      {#each current.tracks as { index, label } (index)}<option value={index}>{label}</option>{/each}
    </select>
  </label>
{/if}

<style>
  .choices { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.75rem; }
  .choices [aria-pressed='true'] { border-color: var(--mark); font-weight: 600; }
  label { display: flex; align-items: center; gap: 0.75rem; max-width: 24rem; margin-top: 0.75rem; }
  select { flex: 1; min-width: 0; }
</style>
