<script lang="ts">
  import { t } from '../lib/i18n';
  import type { TrackInfo } from '../lib/music/score';

  interface Props {
    lyrics: string;
    /** Index of the track that is sung. */
    melody?: number;
    /** Tracks of the score, empty if there is none. */
    tracks: TrackInfo[];
    /** Whether the lyrics came with the file, so nothing has to be matched. */
    written?: boolean;
  }

  /** Lyrics to paste and the track that tells where they are sung. */
  let { lyrics = $bindable(), melody = $bindable(), tracks, written = false }: Props = $props();
</script>

<div class="fields">
  <label>
    {t.score.lyrics}
    <textarea rows="6" bind:value={lyrics} placeholder={t.score.lyricsPlaceholder} spellcheck="false"></textarea>
  </label>
  {#if written}
    <p class="muted">{t.score.writtenHint}</p>
  {:else if lyrics.trim()}
    {#if tracks.length}
      <label>
        {t.score.melody}
        <select bind:value={melody}>
          <option value={undefined}>{t.score.noMelody}</option>
          {#each tracks as track (track.index)}
            <option value={track.index}>{t.score.trackNamed(track.index + 1, track.name)}</option>
          {/each}
        </select>
      </label>
    {/if}
    <p class="muted">{melody === undefined ? t.score.noMelodyHint : t.score.melodyHint}</p>
  {/if}
</div>

<style>
  .fields { display: grid; gap: 0.75rem; }
  p { font-size: 0.875rem; }
</style>
