<script lang="ts">
  import PageBar from '../components/PageBar.svelte';
  import { addFromCollection, listCollection, type Piece } from '../lib/api/admin';
  import { messageOf } from '../lib/api/client';
  import { t } from '../lib/i18n';
  import { paths } from '../lib/state/router.svelte';

  let pieces = $state.raw<Piece[]>();
  let chosen = $state<string[]>([]);
  let error = $state('');
  let message = $state('');
  let busy = $state(false);

  const available = $derived(pieces?.filter((piece) => !piece.added) ?? []);
  const allChosen = $derived(available.length > 0 && chosen.length === available.length);
  const byTitle = (a: Piece, b: Piece) => a.title.localeCompare(b.title, 'de');
  const details = (p: Piece) => [p.artist, t.instruments[p.instrument], ...p.tags].join(' · ');

  async function load() {
    pieces = (await listCollection()).sort(byTitle);
  }
  load().catch((e) => (error = messageOf(e)));

  async function add() {
    busy = true;
    error = message = '';
    try {
      const count = chosen.length;
      await addFromCollection(chosen);
      chosen = [];
      message = t.collection.added(count);
      await load();
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }
</script>

<main class="page">
  <PageBar back={paths.account} backLabel={t.account.title} heading={t.collection.title} />
  <p class="muted">{t.collection.explanation}</p>

  {#if pieces}
    {#if available.length}
      <button class="button all" onclick={() => (chosen = allChosen ? [] : available.map((piece) => piece.id))}>
        {allChosen ? t.collection.chooseNone : t.collection.chooseAll}
      </button>
    {/if}
    <ul>
      {#each pieces as piece (piece.id)}
        <li>
          <label class={{ added: piece.added }}>
            {#if piece.added}
              <input type="checkbox" checked disabled />
            {:else}
              <input type="checkbox" value={piece.id} bind:group={chosen} />
            {/if}
            <span>
              <strong>{piece.title}</strong>
              <span class="muted">{piece.added ? t.collection.alreadyAdded : details(piece)}</span>
            </span>
          </label>
        </li>
      {/each}
    </ul>
  {/if}

  <footer>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if message}<p role="status">{message}</p>{/if}
    {#if available.length}
      <button class="button primary" disabled={busy || !chosen.length} onclick={add}>{t.collection.add(chosen.length)}</button>
    {/if}
  </footer>
</main>

<style>
  .all { margin-top: 1rem; }
  ul { list-style: none; margin: 0.5rem 0 1rem; padding: 0; }
  li { border-bottom: 1px solid var(--line); }
  label { display: flex; align-items: center; gap: 0.875rem; padding: 0.625rem 0; cursor: pointer; }
  label > span { display: grid; font-size: 0.875rem; }
  label strong { font-size: 1rem; color: var(--ink); }
  .added { opacity: 0.6; cursor: default; }
  input { flex: none; width: 1.375rem; min-height: 1.375rem; margin: 0; accent-color: var(--mark); }
  footer { position: sticky; bottom: var(--nav-height, 0px); display: grid; gap: 0.5rem; padding: 0.75rem 0; background: var(--paper); }
</style>
