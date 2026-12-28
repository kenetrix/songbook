<script lang="ts">
  import { messageOf } from '../lib/api/client';
  import { withdrawRequest } from '../lib/api/requests';
  import type { SongRequest } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { dialog } from '../lib/state/dialog.svelte';
  import { requests } from '../lib/state/requests.svelte';
  import { paths } from '../lib/state/router.svelte';
  import { session } from '../lib/state/session.svelte';

  let error = $state('');

  async function load() {
    try {
      await requests.load();
    } catch (e) {
      error = messageOf(e);
    }
  }
  load();

  async function withdraw(request: SongRequest) {
    if (!(await dialog.confirm(t.requests.confirmWithdraw(request.title)))) return;
    error = '';
    try {
      await withdrawRequest(request.id);
      await requests.load();
    } catch (e) {
      error = messageOf(e);
    }
  }

  const details = (r: SongRequest) =>
    [r.artist, session.isAdmin ? t.requests.from(r.requestedBy) : t.requests.status[r.status]]
      .filter(Boolean)
      .join(' · ');
</script>

<main class="page">
  <p class="back"><a class="button bare" href={paths.account}>{t.account.back}</a></p>
  <h1>{session.isAdmin ? t.requests.adminTitle : t.requests.memberTitle}</h1>
  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#if requests.items?.length}
    <ul>
      {#each requests.items as request (request.id)}
        <li>
          <a href={paths.song(request.id)}>
            <strong>{request.title}</strong>
            <span class="muted">{details(request)}</span>
            {#if request.reviewNote}<span>{request.reviewNote}</span>{/if}
          </a>
          {#if !session.isAdmin && request.status !== 'published'}
            <button class="button bare" onclick={() => withdraw(request)}>{t.requests.withdraw}</button>
          {/if}
        </li>
      {/each}
    </ul>
  {:else if requests.items && !error}
    <p class="muted empty">{session.isAdmin ? t.requests.noneForAdmin : t.requests.noneForMember}</p>
  {/if}
</main>

<style>
  .back { margin: -0.5rem -0.5rem 0.5rem; }
  h1 { margin-bottom: 1rem; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; border-bottom: 1px solid var(--line); }
  li a { flex: 1; min-width: 0; display: grid; padding: 0.75rem 0; text-decoration: none; overflow-wrap: anywhere; }
  li span { font-size: 0.875rem; }
  .empty { padding: 2rem 0; }
</style>
