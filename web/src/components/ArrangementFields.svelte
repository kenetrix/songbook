<script lang="ts">
  import { untrack } from 'svelte';
  import type { Arrangement, Instrument } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { inlineChords } from '../lib/music/arrange';
  import { formatTuning, guitarTunings, parseTuning, stringNames, tuningName, type Pitches } from '../lib/music/tuning';
  import ArrangeSheet from './ArrangeSheet.svelte';
  import ArrangementView from './ArrangementView.svelte';
  import Icon from './Icon.svelte';
  import PagesFields from './PagesFields.svelte';

  interface Props {
    arrangement: Arrangement;
    /** Those of the song. */
    instruments: Instrument[];
    /** Whether the name matters, because there may be several tracks to tell apart. */
    named: boolean;
    /** Set if lyrics can be added to the chords. */
    onaddlyrics?: () => void;
    onaddpages: () => void;
    busy: boolean;
  }

  let { arrangement = $bindable(), instruments, named, onaddlyrics, onaddpages, busy }: Props = $props();
  /** The second view shows the result. Chords can also be arranged in it. */
  let preview = $state(untrack(() => arrangement.kind === 'chords' && arrangement.content.trim() !== ''));

  // A file may contain a tuning without a name, which must stay available.
  const imported = untrack(() => parseTuning(arrangement.tuning));
  const tunings: Pitches[] = [...Object.values(guitarTunings), ...(tuningName(imported) ? [] : [imported])];

  const forGuitar = $derived(arrangement.kind === 'score' ? arrangement.instrument === 'guitar' : instruments.includes('guitar'));
  const fromFile = $derived(arrangement.kind === 'score' || arrangement.kind === 'pages');
  const previewLabel = $derived(arrangement.kind === 'chords' ? t.arrange.title : t.editor.preview);
  /** Songs from elsewhere often have their chords above the lyrics. */
  function convertPasted(event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text/plain').replace(/\r\n?/g, '\n');
    if (arrangement.kind !== 'chords' || arrangement.content.trim() || !text) return;
    event.preventDefault();
    arrangement.content = inlineChords(text);
  }

  const placeholder = $derived(
    { lyrics: t.editor.lyricsPlaceholder, tab: t.editor.tabPlaceholder }[arrangement.kind as string] ?? t.editor.chordsPlaceholder,
  );
</script>

<div class="grid">
  {#if named}
    <label>{t.editor.name} <input bind:value={arrangement.name} placeholder={t.editor.namePlaceholder} maxlength="200" /></label>
  {/if}
  {#if arrangement.kind !== 'lyrics'}
    <label>{t.editor.key} <input bind:value={arrangement.key} placeholder={t.editor.keyPlaceholder} maxlength="200" autocapitalize="off" /></label>
    <label>
      {t.editor.tempo}
      <input
        type="number" inputmode="numeric" min="0" max="400" placeholder={t.editor.optional}
        bind:value={() => arrangement.tempo || null, (v) => (arrangement.tempo = v ?? 0)}
      />
    </label>
    {#if forGuitar}
      <label>
        {t.editor.capo}
        <input
          type="number" inputmode="numeric" min="0" max="12" placeholder={t.editor.noCapo}
          bind:value={() => arrangement.capo || null, (v) => (arrangement.capo = v ?? 0)}
        />
      </label>
      {#if arrangement.kind !== 'score'}
        <label>
          {t.tuning.title}
          <select bind:value={arrangement.tuning}>
            {#each tunings as pitches (pitches)}<option value={formatTuning(pitches)}>{t.tuning.label(tuningName(pitches), stringNames(pitches))}</option>{/each}
          </select>
        </label>
      {/if}
    {/if}
  {/if}
</div>

{#if arrangement.kind === 'pages'}
  <PagesFields bind:pages={arrangement.pages} onadd={onaddpages} disabled={busy} />
{:else if fromFile}
  <p class="muted">{t.score.source(arrangement.track + 1)}</p>
  <ArrangementView {arrangement} {instruments} empty="" />
{:else}
  {#if onaddlyrics}
    <button type="button" class="button lyrics" onclick={onaddlyrics}><Icon name="plus" />{t.editor.addLyrics}</button>
  {/if}
  <div class="switch" role="group" aria-label={t.editor.view}>
    <button type="button" class="button" aria-pressed={!preview} onclick={() => (preview = false)}>{t.editor.text}</button>
    <button type="button" class="button" aria-pressed={preview} onclick={() => (preview = true)}>{previewLabel}</button>
  </div>

  <div class={['panes', { preview }]}>
    <textarea
      aria-label={t.editor.content} bind:value={arrangement.content} {placeholder}
      spellcheck="false" autocapitalize="off" autocomplete="off" wrap={arrangement.kind === 'chords' ? 'soft' : 'off'}
      onpaste={convertPasted}
    ></textarea>
    <section aria-label={previewLabel}>
      {#if arrangement.kind === 'chords' && arrangement.content.trim()}
        <ArrangeSheet bind:content={arrangement.content} />
      {:else}
        <ArrangementView {arrangement} {instruments} capo={forGuitar ? arrangement.capo : 0} empty={t.editor.previewEmpty} />
      {/if}
    </section>
  </div>
{/if}

<style>
  .grid:empty { display: none; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: 0.75rem; }
  @media (min-width: 60rem) { .lyrics { justify-self: start; } }
  .switch { display: flex; gap: 0.5rem; }
  .switch .button { flex: 1; }
  .switch [aria-pressed='true'] { background: var(--marker); color: var(--on-marker); border-color: var(--accent); font-weight: 600; }
  textarea { min-height: 22rem; font: 1rem/1.5 var(--mono); resize: vertical; }
  section { min-width: 0; min-height: 22rem; }
  .panes:not(.preview) section, .panes.preview textarea { display: none; }
  @media (min-width: 60rem) {
    .switch { display: none; }
    .panes { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
    .panes:not(.preview) section, .panes.preview textarea { display: block; }
  }
</style>
