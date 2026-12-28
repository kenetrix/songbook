<script lang="ts">
  import { untrack } from 'svelte';
  import type { Instrument } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { modal } from '../lib/modal';
  import { isGenericName, recommendTrack } from '../lib/music/roles';
  import type { ChordOptions, TrackInfo } from '../lib/music/score';
  import LyricsFields from './LyricsFields.svelte';
  import ScoreView from './ScoreView.svelte';

  interface Props {
    /** The file itself, to show a part of the notes. */
    data: Uint8Array;
    tracks: TrackInfo[];
    /** Index of the track that seems to be sung. */
    detectedMelody?: number;
    /** Whether chords have been detected that can be added as well. */
    hasChords: boolean;
    /** Lyrics with chords that the file contains, may be empty. */
    writtenLyrics: string;
    onchoose: (tracks: TrackInfo[], chords?: ChordOptions) => void;
    oncancel: () => void;
  }

  /** Lets the user pick, name and assign the tracks of an imported file. */
  let { data, tracks, detectedMelody, hasChords, writtenLyrics, onchoose, oncancel }: Props = $props();

  let withChords = $state(untrack(() => hasChords));
  let lyrics = $state(untrack(() => writtenLyrics));
  let melody = $state(untrack(() => detectedMelody));
  // Shown first, because players rather want the accompaniment than the melody of the singer.
  const recommended = untrack(() => recommendTrack(tracks, melody)?.index);
  /** Names like "Track 1" are replaced by what is played. */
  const usefulName = ({ name, style }: TrackInfo) => (style && isGenericName(name) ? t.score.styles[style].name : name);
  // All guitars share one version, so taking them along does not get in the way.
  const isChosen = ({ index, instrument }: TrackInfo) => index === recommended || (instrument === 'guitar' && index !== melody);
  let rows = $state(untrack(() => tracks.map((track) => ({ ...track, name: usefulName(track), chosen: isChosen(track) }))));
  const allChosen = $derived(rows.every((row) => row.chosen));
  /** Index of the track of which some bars are shown. */
  let previewed = $state<number>();
  const PREVIEW_BARS = 3;

  function purpose({ index, instrument, style }: TrackInfo): string {
    if (index === melody) return t.score.melodyPurpose;
    return instrument === 'guitar' && style ? t.score.styles[style].purpose : '';
  }
  const chosen = $derived(rows.filter((row) => row.chosen));
  const guitars = $derived(rows.filter((row) => row.instrument === 'guitar'));
  const pianos = $derived(rows.filter((row) => row.instrument === 'piano'));
  const chosenIn = (members: typeof rows) => members.filter((row) => row.chosen).length;
  const count = $derived(chosen.length + (withChords ? 1 : 0));

  function submit(event: SubmitEvent) {
    event.preventDefault();
    // The recommended track is the one that opens.
    const ordered = chosen.toSorted((a, b) => Number(b.index === recommended) - Number(a.index === recommended));
    if (count) onchoose($state.snapshot(ordered), withChords ? { lyrics, melody } : undefined);
  }
</script>

{#snippet group(title: string, hint: string, members: typeof rows)}
  {#if members.length}
    <section>
      <h3>{title}</h3>
      <p class="muted">{hint}</p>
      <ul>
        {#each members as row (row.index)}
          <li>
            <label class="pick">
              <input type="checkbox" bind:checked={row.chosen} />
              <span>
                <strong>{t.score.trackNamed(row.index + 1, tracks.find((track) => track.index === row.index)!.name)}</strong>
                <span class="role">
                  {row.index === melody
                    ? t.score.roles.melody
                    : row.instrument === 'guitar' && row.style ? t.score.styles[row.style].name : t.score.roles[row.instrument]}
                  {#if row.index === recommended}<span class="badge">{t.score.recommended}</span>{/if}
                </span>
                {#if purpose(row)}<span>{purpose(row)}</span>{/if}
                <span class="muted">{t.score.trackFacts(row.notes, row.firstBar, row.lastBar)}</span>
              </span>
            </label>
            <button
              type="button" class="button preview" aria-expanded={previewed === row.index}
              onclick={() => (previewed = previewed === row.index ? undefined : row.index)}
            >
              {previewed === row.index ? t.score.hidePreview : t.score.showPreview}
            </button>
            {#if previewed === row.index}
              <ScoreView
                source={data} track={row.index} instrument={row.instrument} scale={0.9}
                bars={{ first: row.firstBar, count: PREVIEW_BARS }}
              />
            {/if}
            {#if row.chosen}
              <div class="fields">
                <label>{t.score.trackName} <input bind:value={row.name} maxlength="200" /></label>
                <label>
                  {t.editor.instrument}
                  <select bind:value={row.instrument}>
                    {#each Object.entries(t.instruments) as [value, label] (value)}
                      <option value={value as Instrument}>{label}</option>
                    {/each}
                  </select>
                </label>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
{/snippet}

<dialog
  class="modal"
  {@attach modal}
  aria-labelledby="tracks-title"
  oncancel={(e) => {
    e.preventDefault();
    oncancel();
  }}
>
  <form novalidate onsubmit={submit}>
    <h2 id="tracks-title">{t.score.chooseTracks}</h2>
    <p class="muted">{t.score.chooseTracksHint}</p>
    <div>
      <button type="button" class="button" onclick={() => rows.forEach((row) => (row.chosen = !allChosen))}>
        {allChosen ? t.score.chooseNone : t.score.chooseAll}
      </button>
    </div>
    <div class="list">
      {#if hasChords}
        <section>
          <h3>{t.editor.version('chords')}</h3>
          <label class="pick">
            <input type="checkbox" bind:checked={withChords} />
            <span>
              <strong>{t.score.detectChords}</strong>
              <span class="muted">{t.score.detectChordsHint}</span>
            </span>
          </label>
          {#if withChords}
            <div class="lyrics">
              <LyricsFields bind:lyrics bind:melody {tracks} written={writtenLyrics !== '' && lyrics.trim() !== ''} />
            </div>
          {/if}
        </section>
      {/if}
      {@render group(t.editor.version('tab'), t.score.tabVersionHint, guitars)}
      {@render group(t.editor.version('notes'), t.score.notesVersionHint, pianos)}
    </div>
    <p role="status">{t.score.summary(withChords, lyrics.trim() !== '', chosenIn(guitars), chosenIn(pianos))}</p>
    <div class="actions">
      <button type="button" class="button" onclick={oncancel}>{t.cancel}</button>
      <button class="button primary" disabled={count === 0}>{t.score.addTracks}</button>
    </div>
  </form>
</dialog>

<style>
  dialog { width: min(34rem, 100% - 2rem); }
  form { display: grid; grid-template-rows: auto auto auto 1fr auto auto; gap: 0.75rem; max-height: min(44rem, 85dvh); padding: 1.25rem; }
  h2 { font-size: 1.125rem; }
  p { font-size: 0.875rem; }
  h3 { font-size: 1rem; }
  .list { overflow-y: auto; border-block: 1px solid var(--line); }
  section { padding: 0.875rem 0 0.25rem; }
  section + section { border-top: 1px solid var(--line); }
  ul { list-style: none; margin: 0; padding: 0; }
  li + li { border-top: 1px solid var(--line); }
  .pick { display: flex; align-items: center; gap: 0.75rem; min-height: 3.25rem; padding: 0.5rem 0.25rem; color: inherit; cursor: pointer; }
  .pick input { width: 1.375rem; min-height: 1.375rem; flex: none; accent-color: var(--mark); }
  .pick span { display: grid; }
  .pick strong { font-size: 1rem; }
  .pick .role { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; color: var(--mark); }
  .pick span { font-size: 0.875rem; }
  .badge { padding: 0 0.5rem; border-radius: 1rem; background: var(--good); color: var(--paper); font-weight: 600; }
  .preview { margin: 0 0 0.75rem 2.25rem; }
  .lyrics { padding: 0.25rem 0.25rem 0.875rem; }
  .fields { display: grid; grid-template-columns: 1fr 8.5rem; gap: 0.75rem; padding: 0.25rem 0.25rem 0.875rem; }
</style>
