<script lang="ts">
  import { tick } from 'svelte';
  import FavoriteButton from '../components/FavoriteButton.svelte';
  import Icon from '../components/Icon.svelte';
  import TagDialog from '../components/TagDialog.svelte';
  import { messageOf } from '../lib/api/client';
  import type { Instrument, SongSummary } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { findSongs, findTags } from '../lib/library';
  import { connection } from '../lib/state/connection.svelte';
  import { listFilter, listTitle } from '../lib/state/list.svelte';
  import { paths, router } from '../lib/state/router.svelte';
  import { isInstrumentTag } from '../lib/tags';
  import { session } from '../lib/state/session.svelte';

  let songs = $state<SongSummary[]>();
  let tags = $state.raw<string[]>([]);
  let choosingTag = $state(false);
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
        tags = found.filter((tag) => !isInstrumentTag(tag));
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
    <h1>{listTitle()}</h1>
    {#if !connection.offline}
      <a class="button primary add" href={paths.new} aria-label={addLabel} title={addLabel}><Icon name="plus" /></a>
    {/if}
  </header>

  <input type="search" aria-label={t.list.search} placeholder={t.list.searchPlaceholder} bind:value={listFilter.query} />
  <div class="filters" role="group" aria-label={t.list.filter}>
    {#if !connection.offline}
      <button
        class="button favorites" aria-label={t.list.favorites} title={t.list.favorites} aria-pressed={listFilter.favoritesOnly}
        onclick={() => (listFilter.favoritesOnly = !listFilter.favoritesOnly)}
      >
        <Icon name="heart" filled={listFilter.favoritesOnly} />
      </button>
    {/if}
    {#each Object.entries(t.instruments) as [value, label] (value)}
      <button class="button" aria-pressed={listFilter.instrument === value} onclick={() => toggleInstrument(value as Instrument)}>
        {label}
      </button>
    {/each}
    {#if listFilter.tag}
      <button class="button tag" aria-pressed="true" aria-label={t.list.clearTag(listFilter.tag)} onclick={() => (listFilter.tag = '')}>
        <span>{listFilter.tag}</span><Icon name="cross" />
      </button>
    {:else if tags.length}
      <button class="button tag" aria-haspopup="dialog" onclick={() => (choosingTag = true)}>{t.list.tags}<Icon name="down" /></button>
    {/if}
  </div>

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
{#if choosingTag}
  <TagDialog
    {tags} onclose={() => (choosingTag = false)}
    onchoose={(tag) => {
      listFilter.tag = tag;
      choosingTag = false;
    }}
  />
{/if}

<style>
  header { display: flex; align-items: center; justify-content: space-between; min-height: 2.75rem; margin: -0.375rem 0 0.625rem; }
  .add { width: 2.75rem; padding: 0; }
  /* Always a single line, however many tags there are. */
  .filters { display: flex; gap: 0.5rem; margin: 0.75rem 0; }
  .filters .button { flex: none; min-height: 2.5rem; border-radius: 1.25rem; }
  .filters [aria-pressed='true'] { background: var(--marker); color: var(--on-marker); border-color: var(--accent); }
  .filters .favorites { width: 2.75rem; padding: 0; }
  .favorites :global(svg) { width: 1.25rem; height: 1.25rem; }
  .filters .tag { flex: 0 1 auto; min-width: 0; gap: 0.25rem; padding-right: 0.75rem; }
  .tag span { overflow: hidden; text-overflow: ellipsis; }
  .tag :global(svg) { width: 1rem; height: 1rem; }
  /* Leaves room for the name of a chosen tag. */
  @media (max-width: 24rem) {
    .filters { gap: 0.375rem; }
    .filters .button { padding-inline: 0.625rem; }
    .filters .favorites { width: 2.5rem; padding: 0; }
  }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; border-bottom: 1px solid var(--line); }
  li a { flex: 1; min-width: 0; display: grid; padding: 0.75rem 0; text-decoration: none; overflow-wrap: anywhere; }
  li span { font-size: 0.875rem; }
  .empty { padding: 2rem 0; }
</style>
