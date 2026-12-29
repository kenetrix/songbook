<script lang="ts">
  import type { Instrument } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { modal } from '../lib/modal';
  import { guitarFingerings } from '../lib/music/guitar';
  import { pianoKeys } from '../lib/music/piano';
  import { parseChord } from '../lib/music/theory';
  import { formatTuning, stringNames, tuningName, type Pitches } from '../lib/music/tuning';
  import GuitarDiagram from './GuitarDiagram.svelte';
  import PianoDiagram from './PianoDiagram.svelte';

  interface Props {
    name: string;
    instrument: Instrument;
    tuning: Pitches;
    onclose: () => void;
  }

  /** Shows how to play a chord. */
  let { name, instrument, tuning, onclose }: Props = $props();

  const chord = $derived(parseChord(name));
  const fingerings = $derived(chord && instrument === 'guitar' ? guitarFingerings(chord, tuning) : []);
  /** Only worth mentioning if it is not the usual one. */
  const strings = $derived(formatTuning(tuning) ? stringNames(tuning) : undefined);
</script>

<!-- Escape is handled by the browser through oncancel; the click handler only covers the backdrop. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  class="modal"
  {@attach modal}
  aria-labelledby="chord-title"
  oncancel={(e) => {
    e.preventDefault();
    onclose();
  }}
  onclick={(e) => e.target === e.currentTarget && onclose()}
>
  <div class="body">
    <h2 id="chord-title">{name}</h2>
    {#if chord}
      {#if instrument === 'piano'}
        <p class="muted">{t.chord.notes(chord.notes)}</p>
        <PianoDiagram keys={pianoKeys(chord)} label={t.chord.piano(name)} />
      {:else if fingerings.length}
        <p class="muted">{t.chord.fingerings(name, fingerings.length)}</p>
        {#if strings}<p class="tuning">{t.tuning.label(tuningName(tuning), strings)}</p>{/if}
        <div class="fingerings">
          {#each fingerings as frets, i (i)}
            <GuitarDiagram {frets} {strings} label={t.chord.guitar(name, frets)} />
          {/each}
        </div>
      {:else}
        <p>{t.chord.noFingering}</p>
      {/if}
    {:else}
      <p>{t.chord.unknown}</p>
    {/if}
    <button type="button" class="button" onclick={onclose}>{t.close}</button>
  </div>
</dialog>

<style>
  .body { display: grid; gap: 0.75rem; padding: 1.25rem; }
  h2 { font-size: 1.5rem; color: var(--mark); }
  .tuning { color: var(--mark); font-weight: 600; }
  .fingerings { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.25rem; justify-items: center; }
</style>
