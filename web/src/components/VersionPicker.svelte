<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../lib/i18n';
  import { hasTrack, type Version, type VersionType } from '../lib/labels';

  interface Props {
    versions: Version[];
    current: Version | undefined;
    /** Position of the shown arrangement. */
    selected: number;
    onchoose: (type: VersionType, position: number) => void;
    /** Further buttons behind the versions. */
    children?: Snippet;
  }

  /** Chooses a version of a song. */
  let { versions, current, selected, onchoose, children }: Props = $props();

  /** The track last shown of each version. */
  const lastTracks: Partial<Record<VersionType, number>> = {};

  function show(version: Version) {
    if (current) lastTracks[current.type] = selected;
    // Lyrics and chords share their arrangements, so stay with the same one.
    const position = [selected, lastTracks[version.type]].find((p) => p !== undefined && hasTrack(version, p));
    onchoose(version.type, position ?? version.tracks[0]!.index);
  }
</script>

{#if versions.length > 1 || children}
  <div class="choices" role="group" aria-label={t.song.version}>
    {#each versions as version (version.type)}
      <button type="button" class="button" aria-pressed={version.type === current?.type} onclick={() => show(version)}>
        {t.versions[version.type]}
      </button>
    {/each}
    {@render children?.()}
  </div>
{/if}

<style>
  .choices { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.75rem; }
  .choices [aria-pressed='true'] { background: var(--marker); color: var(--on-marker); border-color: var(--accent); font-weight: 600; }
</style>
