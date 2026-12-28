<script lang="ts">
  import FavoriteButton from '../components/FavoriteButton.svelte';
  import Icon from '../components/Icon.svelte';
  import { messageOf } from '../lib/api/client';
  import { listSongs } from '../lib/api/songs';
  import type { Instrument, SongSummary } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { listFilter } from '../lib/state/list.svelte';
  import { paths } from '../lib/state/router.svelte';
  import { session } from '../lib/state/session.svelte';

  let songs = $state<SongSummary[]>();
  let error = $state('');
  const filtered = $derived(listFilter.query.trim() !== '' || listFilter.instrument !== '');

  $effect(() => {
    const filter = { ...listFilter };
    let outdated = false; // discards responses to older input
    const timer = setTimeout(
      async () => {
        try {
          const result = await listSongs(filter);
          if (outdated) return;
          songs = result;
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
    <a class="button primary add" href={paths.new} aria-label={addLabel} title={addLabel}><Icon name="plus" /></a>
  </header>

  <input type="search" aria-label={t.list.search} placeholder={t.list.searchPlaceholder} bind:value={listFilter.query} />
  <div class="filters" role="group" aria-label={t.list.filter}>
    <button class="button" aria-pressed={listFilter.favoritesOnly} onclick={() => (listFilter.favoritesOnly = !listFilter.favoritesOnly)}>
      {t.list.favorites}
    </button>
    {#each Object.entries(t.instruments) as [value, label] (value)}
      <button class="button" aria-pressed={listFilter.instrument === value} onclick={() => toggleInstrument(value as Instrument)}>
        {label}
      </button>
    {/each}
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
          <FavoriteButton
            id={song.id} title={song.title} favorite={song.favorite}
            onchange={(favorite) => (song.favorite = favorite)}
            onerror={(message) => (error = message)}
          />
        </li>
      {/each}
    </ul>
  {:else if songs && !error}
    <p class="muted empty">
      {#if filtered}
        {t.list.noMatches}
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
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; border-bottom: 1px solid var(--line); }
  li a { flex: 1; min-width: 0; display: grid; padding: 0.75rem 0; text-decoration: none; overflow-wrap: anywhere; }
  li span { font-size: 0.875rem; }
  .empty { padding: 2rem 0; }
</style>
