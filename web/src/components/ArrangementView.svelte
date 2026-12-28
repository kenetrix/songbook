<script lang="ts">
  import type { Arrangement } from '../lib/api/types';
  import { parseTuning, type Pitches } from '../lib/music/tuning';
  import PageView from './PageView.svelte';
  import ScoreView from './ScoreView.svelte';
  import SongSheet from './SongSheet.svelte';

  /** Shows the music of an arrangement, whatever kind it is. */
  interface Props {
    arrangement: Arrangement;
    /** Shown if there is no music yet. */
    empty: string;
    /** Semitones to move the chords. */
    shift?: number;
    /** Factor for the size of text and notes. */
    scale?: number;
    lyricsOnly?: boolean;
    /** Reports the tuning that a file contains. */
    ontuning?: (pitches: Pitches) => void;
  }

  let { arrangement, empty, shift = 0, scale = 1, lyricsOnly = false, ontuning }: Props = $props();
</script>

{#if arrangement.kind === 'pages'}
  <PageView pages={arrangement.pages} {scale} />
{:else if arrangement.kind === 'score'}
  <ScoreView source={arrangement.fileId} track={arrangement.track} instrument={arrangement.instrument} {scale} {ontuning} />
{:else if arrangement.content.trim()}
  <SongSheet
    content={arrangement.content} kind={arrangement.kind} instrument={arrangement.instrument}
    tuning={parseTuning(arrangement.tuning)} {shift} {scale} {lyricsOnly}
  />
{:else}
  <p class="muted">{empty}</p>
{/if}
