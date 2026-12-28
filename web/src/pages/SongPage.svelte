<script lang="ts">
  import ArrangementView from '../components/ArrangementView.svelte';
  import FavoriteButton from '../components/FavoriteButton.svelte';
  import Icon from '../components/Icon.svelte';
  import PageBar from '../components/PageBar.svelte';
  import PlayBar from '../components/PlayBar.svelte';
  import TrackPicker from '../components/TrackPicker.svelte';
  import VersionPicker from '../components/VersionPicker.svelte';
  import { messageOf } from '../lib/api/client';
  import { reviewRequest } from '../lib/api/requests';
  import type { Instrument, Song } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { hasTrack, playableVersionsOf, type VersionType } from '../lib/labels';
  import { openSong } from '../lib/library';
  import { transposeKey } from '../lib/music/transpose';
  import { formatTuning, parseTuning, stringNames, tuningName } from '../lib/music/tuning';
  import { connection } from '../lib/state/connection.svelte';
  import { fontSize } from '../lib/state/fontsize.svelte';
  import { listFilter, listTitle } from '../lib/state/list.svelte';
  import { SongPlaySettings } from '../lib/state/playsettings.svelte';
  import { instrumentsOf } from '../lib/tags';
  import { requests } from '../lib/state/requests.svelte';
  import { paths, router } from '../lib/state/router.svelte';
  import { session } from '../lib/state/session.svelte';

  let { id }: { id: number } = $props();

  let song = $state<Song>();
  let settings = $state.raw<SongPlaySettings>();
  let selected = $state(0);
  let chosenType = $state<VersionType>();
  let error = $state('');
  let reviewNote = $state('');
  let busy = $state(false);

  let heading = $state<HTMLElement>();
  let headingHidden = $state(false);
  $effect(() => {
    if (!heading) return;
    // The bar covers the upper 56 pixels.
    const observer = new IntersectionObserver(([entry]) => (headingHidden = !entry!.isIntersecting), { rootMargin: '-56px 0px 0px' });
    observer.observe(heading);
    return () => observer.disconnect();
  });

  const requestsTitle = $derived(session.isAdmin ? t.requests.adminTitle : t.requests.memberTitle);
  const isRequest = $derived(song !== undefined && song.status !== 'published');

  const arrangement = $derived(song?.arrangements[selected]);
  const versions = $derived(song ? playableVersionsOf(song.arrangements) : []);
  const version = $derived.by(() => {
    const matching = versions.filter((v) => hasTrack(v, selected));
    // Songs open with their chords, not with the lyrics alone.
    return matching.find((v) => v.type === chosenType) ?? matching.at(-1);
  });
  const lyricsOnly = $derived(version?.type === 'lyrics');
  // The same for all arrangements, so that the page does not jump when switching.
  const isWide = $derived(song?.arrangements.some((a) => a.kind === 'score' || a.kind === 'pages'));
  const play = $derived(arrangement && settings?.of(arrangement));
  const key = $derived(arrangement?.key && play && transposeKey(arrangement.key, play.transpose));
  /** Tunings found in files by the ID of the arrangement. Older imports have not stored them. */
  let fileTunings = $state<Record<number, string>>({});
  const storedTuning = $derived(arrangement?.instrument === 'guitar' && (arrangement.tuning || fileTunings[arrangement.id]));
  /** Undefined for the usual one. */
  const tuning = $derived(storedTuning ? parseTuning(storedTuning) : undefined);
  const facts = $derived(
    arrangement && play && !lyricsOnly
      ? [
          key && t.song.key(key),
          play.capo && t.song.capo(play.capo),
          arrangement.tempo && t.song.tempo(arrangement.tempo),
        ].filter(Boolean).join(' · ')
      : '',
  );

  async function load() {
    try {
      const loaded = await openSong(id);
      settings = new SongPlaySettings(id, loaded.playSettings, (e) => {
        // Without a connection a change lasts until the song is closed.
        if (!connection.offline) error = messageOf(e);
      });
      song = loaded;
    } catch (e) {
      error = messageOf(e);
    }
  }
  load();
  $effect(() => () => settings?.flush());

  /** Prepares the list for all songs with this tag or instrument. */
  function showAll(filter: { tag: string } | { instrument: Instrument }) {
    Object.assign(listFilter, { query: '', instrument: '', tag: '', favoritesOnly: false, ...filter });
    router.forgetScroll('songs');
  }

  async function review(status: 'published' | 'rejected') {
    busy = true;
    error = '';
    try {
      await reviewRequest(id, status, status === 'rejected' ? reviewNote : '');
      await requests.load();
      router.replace(paths.requests);
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }
</script>

<main class={['page', { wide: isWide }]}>
  <PageBar
    back={isRequest ? paths.requests : paths.songs} backLabel={isRequest ? requestsTitle : listTitle()}
    title={headingHidden ? song?.title : undefined}
  >
    {#if song && session.isAdmin && !connection.offline}
      <a class="button bare" href={paths.edit(id)} aria-label={t.song.edit} title={t.song.edit}><Icon name="edit" /></a>
    {/if}
  </PageBar>

  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#if song && arrangement}
    {#if isRequest}
      <section class="review">
        <strong>{t.requests.status[song.status]}</strong>
        {#if song.reviewNote}<p>{song.reviewNote}</p>{/if}
        {#if session.isAdmin}
          <label>{t.requests.reviewNote} <input bind:value={reviewNote} maxlength="5000" /></label>
          <div>
            <button class="button primary" disabled={busy} onclick={() => review('published')}>{t.requests.publish}</button>
            <button class="button danger" disabled={busy} onclick={() => review('rejected')}>{t.requests.reject}</button>
          </div>
        {/if}
      </section>
    {/if}

    <div class="title">
      <h1 bind:this={heading}>{song.title}</h1>
      {#if !isRequest && !connection.offline}
        <FavoriteButton
          {id} title={song.title} favorite={song.favorite}
          onchange={(favorite) => song && (song.favorite = favorite)}
          onerror={(message) => (error = message)}
        />
      {/if}
    </div>
    {#if song.artist}<p class="muted">{song.artist}</p>{/if}

    <VersionPicker
      {versions} current={version} {selected}
      onchoose={(type, position) => {
        chosenType = type;
        selected = position;
      }}
    />
    {#if version}<TrackPicker {version} bind:selected />{/if}

    {#if facts}<p class="muted facts">{facts}</p>{/if}
    {#if tuning && !lyricsOnly}
      <p class="tuning"><Icon name="tuningFork" />{t.tuning.label(tuningName(tuning), stringNames(tuning))}</p>
    {/if}
    <div class="content">
      <ArrangementView
        {arrangement} {lyricsOnly} empty={t.song.empty} shift={play?.shift} scale={fontSize.current}
        ontuning={(pitches) => (fileTunings[arrangement.id] = formatTuning(pitches))}
      />
    </div>
    <div class="tags" role="group" aria-label={t.editor.tags}>
      {#each instrumentsOf(song.arrangements) as instrument (instrument)}
        <a class="button" href={paths.songs} onclick={() => showAll({ instrument })}>{t.instruments[instrument]}</a>
      {/each}
      {#each song.tags as tag (tag)}
        <a class="button" href={paths.songs} onclick={() => showAll({ tag })}>{tag}</a>
      {/each}
    </div>
    {#if song.note}<p class="note">{song.note}</p>{/if}
  {/if}
</main>
{#if arrangement && settings}<PlayBar {arrangement} {lyricsOnly} {settings} />{/if}

<style>
  /* Room for the play bar, so that it never covers the last line. */
  .page { padding-bottom: calc(6.5rem + env(safe-area-inset-bottom)); }
  .wide { max-width: 72rem; }
  /* The button is taller than the title and must not push the artist away. */
  .title { display: flex; align-items: center; gap: 0.25rem; }
  .title > :global(button) { flex: none; margin-block: -0.5rem; }
  .review { display: grid; gap: 0.75rem; margin-bottom: 1.25rem; padding: 1rem; background: var(--raised); border: 1px solid var(--line); border-radius: var(--radius); }
  .review div { display: flex; gap: 0.5rem; }
  .facts { margin-top: 0.5rem; font-size: 0.875rem; }
  /* Whoever misses this plays wrong notes. */
  .tuning { display: inline-flex; align-items: center; gap: 0.5rem; margin-top: 0.75rem; padding: 0.375rem 0.75rem; border: 1px solid var(--mark); border-radius: 1.25rem; color: var(--mark); font-size: 0.9375rem; font-weight: 600; }
  .tuning > :global(svg) { width: 1.125rem; height: 1.125rem; }
  /* alphaTab uses layers of its own, which must not cover the bars. */
  .content { margin-top: 1.25rem; isolation: isolate; }
  .tags { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 2rem; }
  .tags .button { font-size: 0.875rem; border-radius: 1.375rem; }
  .note { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid var(--line); white-space: pre-wrap; }
</style>
