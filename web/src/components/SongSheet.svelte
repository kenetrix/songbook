<script lang="ts">
  import type { Instrument, Kind } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { isPlayable } from '../lib/music/chords';
  import { parseSheet, plainLyrics } from '../lib/music/sheet';
  import { transposeSheet } from '../lib/music/transpose';
  import type { Pitches } from '../lib/music/tuning';
  import ChordDialog from './ChordDialog.svelte';

  interface Props {
    content: string;
    kind: Kind;
    instruments: Instrument[];
    /** Fret of the capo that the chords are written for. */
    capo: number;
    /** Tuning of the guitar, for the diagrams. */
    tuning: Pitches;
    /** Semitones to move the chords. */
    shift: number;
    /** Factor for the font size. */
    scale: number;
    /** Leaves out the chords and everything else that is not sung. */
    lyricsOnly: boolean;
  }

  let { content, kind, instruments, capo, tuning, shift, scale, lyricsOnly }: Props = $props();
  /** Chord whose diagram is open. */
  let shown = $state<string>();
  const lines = $derived.by(() => {
    if (kind === 'tab') return [];
    const sheet = parseSheet(content);
    return lyricsOnly || kind === 'lyrics' ? plainLyrics(sheet) : transposeSheet(sheet, shift);
  });
</script>

{#if kind === 'tab'}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <pre class="tab" tabindex="0" style:--scale={scale}>{content}</pre>
{:else}
  <div class="sheet" style:--scale={scale}>
    {#each lines as line, i (i)}
      {#if line.type === 'lyrics'}
        <p class={{ chords: line.hasChords, bare: !line.hasText }}>
          {#each line.words as word, w (w)}<span class="word"
              >{#each word as piece, p (p)}<span class="piece"
                  >{#if line.hasChords}{#if isPlayable(piece.chord)}<button
                      type="button" class="chord" onclick={() => (shown = piece.chord)}>{piece.chord}</button
                    >{:else}<b>{piece.chord}</b>{/if}{/if}<span>{piece.text}</span></span
                >{/each}</span
            >{/each}
        </p>
      {:else if line.type === 'section'}
        <h2>{line.label}</h2>
      {:else if line.type === 'comment'}
        <p class="comment">{line.text}</p>
      {:else if line.type === 'tab'}
        {#if shift}<p class="comment">{t.play.tabNotTransposed}</p>{/if}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <pre class="tab" tabindex="0">{line.text}</pre>
      {:else}
        <div class="gap"></div>
      {/if}
    {/each}
  </div>
{/if}
{#if shown}<ChordDialog name={shown} {instruments} {capo} {tuning} onclose={() => (shown = undefined)} />{/if}

<style>
  /* The lyrics come first, the chords are a quiet hint above them. */
  .sheet { font-size: calc(1.1875rem * var(--scale)); line-height: 1.4; }
  p.chords { margin-bottom: 0.3rem; }
  .word { display: inline-block; vertical-align: bottom; }
  .piece { display: inline-flex; flex-direction: column; vertical-align: bottom; white-space: pre; }
  .piece > span { min-height: 1.4em; font-weight: 600; }
  .bare .piece > span { height: 0; min-height: 0; visibility: hidden; }
  b, .chord { min-height: 1.4em; padding: 0 0.35em 0 0; color: color-mix(in oklab, var(--mark) 75%, var(--muted)); font-size: calc(0.8125rem * var(--scale)); font-weight: 500; line-height: 1.4; text-align: left; }
  .chord { position: relative; border: 0; background: none; cursor: pointer; }
  /* A larger area to tap than the text itself. */
  .chord::after { content: ''; position: absolute; inset: -0.5rem 0 -0.625rem -0.25rem; }
  b:empty { padding: 0; }
  h2 { margin: 0.75rem 0 0.25rem; font-size: calc(0.9375rem * var(--scale)); color: var(--muted); }
  .comment { font-size: calc(1rem * var(--scale)); font-style: italic; color: var(--muted); }
  .gap { height: 1rem; }
  .tab { margin: 0.5rem 0; overflow-x: auto; font: calc(0.8125rem * var(--scale))/1.45 var(--mono); }
</style>
