<script lang="ts">
  import type { Arrangement, Instrument } from '../lib/api/types';
  import { parseTuning, type Pitches } from '../lib/music/tuning';
  import PageView from './PageView.svelte';
  import ScoreView from './ScoreView.svelte';
  import SongSheet from './SongSheet.svelte';

  /** Shows the music of an arrangement, whatever kind it is. */
  interface Props {
    arrangement: Arrangement;
    /** Those of the song, for the chords. */
    instruments: Instrument[];
    /** Shown if there is no music yet. */
    empty: string;
    /** Semitones to move the chords. */
    shift?: number;
    /** Fret of the capo that the chords are written for. */
    capo?: number;
    /** Factor for the size of text and notes. */
    scale?: number;
    lyricsOnly?: boolean;
    /** Reports the tuning that a file contains. */
    ontuning?: (pitches: Pitches) => void;
  }

  let { arrangement, instruments, empty, shift = 0, capo = 0, scale = 1, lyricsOnly = false, ontuning }: Props = $props();
</script>

{#if arrangement.kind === 'pages'}
  <PageView pages={arrangement.pages} {scale} />
{:else if arrangement.kind === 'score'}
  <ScoreView source={arrangement.fileId} track={arrangement.track} instrument={arrangement.instrument} {scale} {ontuning} />
{:else if arrangement.content.trim()}
  <SongSheet
    content={arrangement.content} kind={arrangement.kind} {instruments} {capo}
    tuning={parseTuning(arrangement.tuning)} {shift} {scale} {lyricsOnly}
  />
{:else}
  <p class="muted">{empty}</p>
{/if}
