<script lang="ts">
  import type { Instrument } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { modal } from '../lib/modal';
  import { guitarFingerings } from '../lib/music/guitar';
  import { pianoKeys } from '../lib/music/piano';
  import { transposeChord } from '../lib/music/transpose';
  import { parseChord } from '../lib/music/theory';
  import { formatTuning, stringNames, tuningName, type Pitches } from '../lib/music/tuning';
  import { chordView } from '../lib/state/chordview.svelte';
  import GuitarDiagram from './GuitarDiagram.svelte';
  import PianoDiagram from './PianoDiagram.svelte';

  interface Props {
    name: string;
    /** The user can choose if there are several. */
    instruments: Instrument[];
    /** Fret of the capo that the chord is written for. */
    capo: number;
    tuning: Pitches;
    onclose: () => void;
  }

  /** Shows how to play a chord. */
  let { name, instruments, capo, tuning, onclose }: Props = $props();

  const instrument = $derived(instruments.length > 1 ? chordView.instrument : (instruments[0] ?? 'guitar'));
  /** A piano has no capo and plays what the guitar sounds like. */
  const played = $derived(instrument === 'piano' ? transposeChord(name, capo) : name);
  const chord = $derived(parseChord(played));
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
    {#if instruments.length > 1}
      <div class="instruments" role="group" aria-label={t.chord.instrument}>
        {#each instruments as option (option)}
          <button type="button" class="button" aria-pressed={option === instrument} onclick={() => (chordView.instrument = option)}>{t.instruments[option]}</button>
        {/each}
      </div>
    {/if}
    {#if chord}
      {#if instrument === 'piano'}
        {#if played !== name}<p class="tuning">{t.chord.sounding(played, capo)}</p>{/if}
        <p class="muted">{t.chord.notes(chord.notes)}</p>
        <PianoDiagram keys={pianoKeys(chord)} label={t.chord.piano(played)} />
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
  .instruments { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
  .instruments [aria-pressed='true'] { background: var(--marker); color: var(--on-marker); border-color: var(--accent); font-weight: 600; }
  .tuning { color: var(--mark); font-weight: 600; }
  .fingerings { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.25rem; justify-items: center; }
</style>
