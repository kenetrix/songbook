<script lang="ts">
  import { untrack } from 'svelte';
  import type { Arrangement, Kind } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { formatTuning, guitarTunings, parseTuning, stringNames, tuningName, type Pitches } from '../lib/music/tuning';
  import ArrangementView from './ArrangementView.svelte';
  import Icon from './Icon.svelte';
  import PagesFields from './PagesFields.svelte';

  interface Props {
    arrangement: Arrangement;
    /** Whether the name matters, because there are several arrangements to tell apart. */
    named: boolean;
    /** Set if lyrics can be added to the chords. */
    onaddlyrics?: () => void;
    onaddpages: () => void;
    /** Lets the user take more tracks from the file of the arrangement. */
    onaddtracks: () => void;
    busy: boolean;
  }

  let { arrangement = $bindable(), named, onaddlyrics, onaddpages, onaddtracks, busy }: Props = $props();
  let preview = $state(false);

  // A file may contain a tuning without a name, which must stay available.
  const imported = untrack(() => parseTuning(arrangement.tuning));
  const tunings: Pitches[] = [...Object.values(guitarTunings), ...(tuningName(imported) ? [] : [imported])];

  /** Kinds that are entered as text. The others come from an import. */
  const textKinds = $derived<Kind[]>(arrangement.instrument === 'guitar' ? ['chords', 'tab'] : ['chords']);
  const fromFile = $derived(arrangement.kind === 'score' || arrangement.kind === 'pages');

  /** One of the tracks that are shown together as a tab. */
  const isTrack = $derived(arrangement.kind === 'score' && arrangement.instrument === 'guitar');

  /** Tabs are for guitar only. The text stays, it can be read as chords, too. */
  function dropTabForPiano() {
    if (arrangement.instrument === 'piano' && arrangement.kind === 'tab') arrangement.kind = 'chords';
  }

  const placeholder = $derived(
    arrangement.kind === 'tab' ? t.editor.tabPlaceholder : t.editor.chordsPlaceholder,
  );
</script>

<div class="grid">
  {#if named}
    <label>
      {isTrack ? t.score.trackName : t.editor.arrangementName}
      <input bind:value={arrangement.name} placeholder={isTrack ? '' : t.editor.arrangementNamePlaceholder} maxlength="200" />
    </label>
  {/if}
  <label>
    {t.editor.instrument}
    <select bind:value={arrangement.instrument} onchange={dropTabForPiano}>
      {#each Object.entries(t.instruments) as [value, label] (value)}<option {value}>{label}</option>{/each}
    </select>
  </label>
  <label>
    {t.editor.kind}
    {#if fromFile || textKinds.length === 1}
      <input readonly value={isTrack ? t.kinds.tab : t.kinds[arrangement.kind]} />
    {:else}
      <select bind:value={arrangement.kind}>
        {#each textKinds as kind (kind)}<option value={kind}>{t.kinds[kind]}</option>{/each}
      </select>
    {/if}
  </label>
  <label>{t.editor.key} <input bind:value={arrangement.key} placeholder={t.editor.keyPlaceholder} maxlength="200" autocapitalize="off" /></label>
  <label>
    {t.editor.tempo}
    <input
      type="number" inputmode="numeric" min="0" max="400" placeholder={t.editor.optional}
      bind:value={() => arrangement.tempo || null, (v) => (arrangement.tempo = v ?? 0)}
    />
  </label>
  {#if arrangement.instrument === 'guitar'}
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
</div>

{#if arrangement.kind === 'pages'}
  <PagesFields bind:pages={arrangement.pages} onadd={onaddpages} disabled={busy} />
{:else if fromFile}
  <p class="muted">{t.score.source(arrangement.track + 1)}</p>
  <button type="button" class="button more" disabled={busy} onclick={onaddtracks}><Icon name="plus" />{t.score.addMoreTracks}</button>
  <ArrangementView {arrangement} empty="" />
{:else}
  {#if onaddlyrics}
    <button type="button" class="button lyrics" onclick={onaddlyrics}><Icon name="plus" />{t.editor.addLyrics}</button>
  {/if}
  <div class="switch" role="group" aria-label={t.editor.view}>
    <button type="button" class="button" aria-pressed={!preview} onclick={() => (preview = false)}>{t.editor.text}</button>
    <button type="button" class="button" aria-pressed={preview} onclick={() => (preview = true)}>{t.editor.preview}</button>
  </div>

  <div class={['panes', { preview }]}>
    <textarea
      aria-label={t.editor.content} bind:value={arrangement.content} {placeholder}
      spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"
    ></textarea>
    <section aria-label={t.editor.preview}>
      <ArrangementView {arrangement} empty={t.editor.previewEmpty} />
    </section>
  </div>
{/if}

<style>
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: 0.75rem; }
  @media (min-width: 60rem) { .lyrics, .more { justify-self: start; } }
  .switch { display: flex; gap: 0.5rem; }
  .switch .button { flex: 1; }
  .switch [aria-pressed='true'] { border-color: var(--mark); font-weight: 600; }
  textarea { min-height: 22rem; font: 1rem/1.5 var(--mono); resize: vertical; }
  section { min-width: 0; min-height: 22rem; }
  .panes:not(.preview) section, .panes.preview textarea { display: none; }
  @media (min-width: 60rem) {
    .switch { display: none; }
    .panes { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
    .panes:not(.preview) section, .panes.preview textarea { display: block; }
  }
  input[readonly] { background: none; border-style: dashed; }
</style>
