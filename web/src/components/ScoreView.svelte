<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { messageOf } from '../lib/api/client';
  import { downloadFile } from '../lib/api/files';
  import type { Instrument } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import type { Pitches } from '../lib/music/tuning';
  import { theme } from '../lib/state/theme.svelte';

  interface Props {
    /** ID of an uploaded file or the content of one that is not uploaded yet. */
    source: number | Uint8Array;
    track: number;
    instrument: Instrument;
    scale: number;
    /** Part to show, counted from 1. Otherwise everything. */
    bars?: { first: number; count: number };
    /** Reports the tuning that the file contains, if it is shown as tab. */
    ontuning?: (pitches: Pitches) => void;
  }

  /** One track of a Guitar Pro or MusicXML file. */
  let { source, track, instrument, scale, bars, ontuning }: Props = $props();

  let container: HTMLDivElement;
  let busy = $state(true);
  let error = $state('');

  const systemDark = new MediaQuery('prefers-color-scheme: dark');
  // The library is loaded here on purpose, only scores need it.
  const loaded = $derived(Promise.all([import('../lib/music/score'), typeof source === 'number' ? downloadFile(source) : source]));

  $effect(() => {
    // The colors are fixed while drawing, so a new theme needs a new drawing.
    void theme.current;
    void systemDark.current;
    const options = {
      track,
      instrument,
      scale,
      bars,
      onTuning: (pitches: Pitches) => ontuning?.(pitches),
      onError: (e: unknown) => {
        console.error(e);
        error = t.score.failed;
      },
    };
    let outdated = false;
    let remove = () => {};
    busy = true;
    error = '';
    loaded
      .then(([score, data]) => {
        if (!outdated) remove = score.drawScore(container, data, options);
      })
      .catch((e) => {
        if (!outdated) error = messageOf(e);
      })
      .finally(() => {
        if (!outdated) busy = false;
      });
    return () => {
      outdated = true;
      remove();
    };
  });
</script>

{#if error}<p class="error" role="alert">{error}</p>{:else if busy}<p class="muted">{t.score.loading}</p>{/if}
<div bind:this={container}></div>
