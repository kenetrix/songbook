<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../lib/i18n';
  import { modal } from '../lib/modal';
  import { losesChords } from '../lib/music/addlyrics';
  import type { ScoreInfo } from '../lib/music/score';
  import LyricsFields from './LyricsFields.svelte';

  interface Props {
    /** The chords to which the lyrics are added. */
    content: string;
    /** The file from which the chords came, if it is known. */
    score?: ScoreInfo;
    onadd: (lyrics: string, melody?: number) => void;
    oncancel: () => void;
  }

  /** Adds lyrics to a version that so far only has chords. */
  let { content, score, onadd, oncancel }: Props = $props();

  let lyrics = $state('');
  let melody = $state(untrack(() => score?.melody));
  const replacesChords = $derived(score !== undefined && losesChords(content, { bars: score.bars, melody }));

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (lyrics.trim()) onadd(lyrics, melody);
  }
</script>

<dialog
  class="modal"
  {@attach modal}
  aria-labelledby="lyrics-title"
  oncancel={(e) => {
    e.preventDefault();
    oncancel();
  }}
>
  <form novalidate onsubmit={submit}>
    <h2 id="lyrics-title">{t.editor.addLyrics}</h2>
    <p class="muted">{t.editor.addLyricsHint}</p>
    <LyricsFields bind:lyrics bind:melody tracks={score?.tracks ?? []} />
    {#if replacesChords}<p class="error">{t.editor.replacesChords}</p>{/if}
    <div class="actions">
      <button type="button" class="button" onclick={oncancel}>{t.cancel}</button>
      <button class="button primary" disabled={!lyrics.trim()}>{t.editor.insertLyrics}</button>
    </div>
  </form>
</dialog>

<style>
  dialog { width: min(34rem, 100% - 2rem); }
  form { display: grid; gap: 0.75rem; max-height: 85dvh; padding: 1.25rem; overflow-y: auto; }
  h2 { font-size: 1.125rem; }
  p { font-size: 0.875rem; }
</style>
