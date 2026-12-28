<script lang="ts">
  import { tick } from 'svelte';
  import FavoriteButton from '../components/FavoriteButton.svelte';
  import Icon from '../components/Icon.svelte';
  import { messageOf } from '../lib/api/client';
  import type { Instrument, SongSummary } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { findSongs, findTags } from '../lib/library';
  import { connection } from '../lib/state/connection.svelte';
  import { listFilter } from '../lib/state/list.svelte';
  import { paths, router } from '../lib/state/router.svelte';
  import { session } from '../lib/state/session.svelte';

  let songs = $state<SongSummary[]>();
  let tags = $state.raw<string[]>([]);
  let error = $state('');
  const filtered = $derived(listFilter.query.trim() !== '' || listFilter.instrument !== '' || listFilter.tag !== '');

  $effect(() => {
    const filter = { ...listFilter };
    void connection.offline; // Without a connection there are other songs to show.
    let outdated = false; // discards responses to older input
    const timer = setTimeout(
      async () => {
        try {
          const result = await findSongs(filter);
          if (outdated) return;
          const isFirst = !songs;
          songs = result;
          if (isFirst) tick().then(() => router.restoreScroll());
          error = '';
        } catch (e) {
          if (!outdated) error = messageOf(e);
        }
      },
      filter.query ? 150 : 0,
    );
    return () => {
      outdated = true;
      clearTimeout(timer);
    };
  });

  $effect(() => {
    void connection.offline;
    findTags().then(
      (found) => {
        tags = found;
        // The chosen tag may be gone after a song was edited.
        if (!found.includes(listFilter.tag)) listFilter.tag = '';
      },
      () => {}, // The list of songs reports the error.
    );
  });

  function toggleInstrument(value: Instrument) {
    listFilter.instrument = listFilter.instrument === value ? '' : value;
  }

  const details = (s: SongSummary) =>
    [s.artist, ...s.instruments.map((i) => t.instruments[i]), s.key].filter(Boolean).join(' · ');

  const addLabel = $derived(session.isAdmin ? t.editor.newSong : t.requests.create);
</script>

<main class="page">
  <header>
    <h1>{t.nav.songs}</h1>
    {#if !connection.offline}
      <a class="button primary add" href={paths.new} aria-label={addLabel} title={addLabel}><Icon name="plus" /></a>
    {/if}
  </header>

  <input type="search" aria-label={t.list.search} placeholder={t.list.searchPlaceholder} bind:value={listFilter.query} />
  <div class="filters" role="group" aria-label={t.list.filter}>
    {#if !connection.offline}
      <button class="button" aria-pressed={listFilter.favoritesOnly} onclick={() => (listFilter.favoritesOnly = !listFilter.favoritesOnly)}>
        {t.list.favorites}
      </button>
    {/if}
    {#each Object.entries(t.instruments) as [value, label] (value)}
      <button class="button" aria-pressed={listFilter.instrument === value} onclick={() => toggleInstrument(value as Instrument)}>
        {label}
      </button>
    {/each}
  </div>
  {#if tags.length}
    <div class="filters tags" role="group" aria-label={t.list.tags}>
      {#each tags as tag (tag)}
        <button class="button" aria-pressed={listFilter.tag === tag} onclick={() => (listFilter.tag = listFilter.tag === tag ? '' : tag)}>{tag}</button>
      {/each}
    </div>
  {/if}

  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#if songs?.length}
    <ul>
      {#each songs as song (song.id)}
        <li>
          <a href={paths.song(song.id)}>
            <strong>{song.title}</strong>
            <span class="muted">{details(song)}</span>
          </a>
          {#if !connection.offline}
            <FavoriteButton
              id={song.id} title={song.title} favorite={song.favorite}
              onchange={(favorite) => (song.favorite = favorite)}
              onerror={(message) => (error = message)}
            />
          {/if}
        </li>
      {/each}
    </ul>
  {:else if songs && !error}
    <p class="muted empty">
      {#if filtered}
        {t.list.noMatches}
      {:else if connection.offline}
        {t.offline.nothingSaved}
      {:else if listFilter.favoritesOnly}
        {t.list.noFavorites}
      {:else}
        {session.isAdmin ? t.list.noSongs : t.list.noSongsForMember}
      {/if}
    </p>
  {/if}
</main>

<style>
  header { display: flex; align-items: center; justify-content: space-between; min-height: 2.75rem; margin: -0.375rem 0 0.625rem; }
  .add { width: 2.75rem; padding: 0; }
  .filters { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.75rem 0; }
  .filters [aria-pressed='true'] { background: var(--action); color: var(--on-action); border-color: var(--action); }
  /* One line to swipe through, however many tags there are. */
  .tags { flex-wrap: nowrap; margin: 0 -1rem 0.75rem; padding: 0.25rem 1rem; overflow-x: auto; scrollbar-width: none; }
  .tags .button { flex: none; min-height: 2.5rem; padding: 0 0.75rem; font-size: 0.875rem; border-radius: 1.25rem; }
  @media (min-width: 60rem) { .tags { flex-wrap: wrap; } }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; border-bottom: 1px solid var(--line); }
  li a { flex: 1; min-width: 0; display: grid; padding: 0.75rem 0; text-decoration: none; overflow-wrap: anywhere; }
  li span { font-size: 0.875rem; }
  .empty { padding: 2rem 0; }
</style>
