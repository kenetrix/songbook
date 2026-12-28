<script lang="ts">
  import { t } from '../lib/i18n';
  import { connection } from '../lib/state/connection.svelte';
  import { listFilter, showsFavorites } from '../lib/state/list.svelte';
  import { requests } from '../lib/state/requests.svelte';
  import { paths } from '../lib/state/router.svelte';
  import { session } from '../lib/state/session.svelte';
  import InstrumentMenu from './InstrumentMenu.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  interface Tab {
    page: string;
    /** Without a path the tab opens the choice of instruments. */
    path?: string;
    label: string;
    icon: IconName;
    badge?: number;
    /** What tapping the tab again does, while its page is open. */
    again?: () => void;
  }

  let { current }: { current: string } = $props();

  /** Pages below the account keep its tab highlighted. */
  const active = $derived(['security', 'userName', 'devices', 'requests', 'users', 'update', 'sso'].includes(current) ? 'account' : current);

  let choosing = $state(false);
  let chooser = $state<HTMLButtonElement>();
  function closeMenu() {
    choosing = false;
    chooser?.focus({ preventScroll: true });
  }

  function toggleFavorites() {
    if (connection.offline) return;
    listFilter.favoritesOnly = !listFilter.favoritesOnly;
    scrollTo(0, 0);
  }

  function open(tab: Tab) {
    choosing = false;
    if (current === tab.page) tab.again?.();
  }

  const currentOf = (tab: Tab) => (active === tab.page ? 'page' : undefined);

  const tabs = $derived<Tab[]>([
    { page: 'songs', path: paths.songs, label: t.nav.songs, icon: showsFavorites() ? 'heart' : 'songs', again: toggleFavorites },
    { page: 'instrument', label: t.nav.instrument, icon: 'tuningFork' },
    {
      page: 'account',
      path: paths.account,
      label: t.account.title,
      icon: 'user',
      badge: session.isAdmin ? requests.pendingCount : 0,
    },
  ]);
</script>

{#snippet content(tab: Tab)}
  <span class="icon">
    <Icon name={tab.icon} />
    {#if tab.badge}<span class="badge" role="img" aria-label={t.requests.pending(tab.badge)}>{tab.badge}</span>{/if}
  </span>
  {tab.label}
{/snippet}

{#if choosing}<InstrumentMenu onclose={closeMenu} />{/if}
<nav aria-label={t.nav.label}>
  {#each tabs as tab (tab.page)}
    {#if tab.path}
      <a class="tab" href={tab.path} aria-current={currentOf(tab)} onclick={() => open(tab)}>{@render content(tab)}</a>
    {:else}
      <button
        type="button" class="tab" aria-current={currentOf(tab)} aria-expanded={choosing} aria-controls="instrument-menu"
        bind:this={chooser} onclick={() => (choosing = !choosing)}>{@render content(tab)}</button
      >
    {/if}
  {/each}
</nav>

<style>
  nav {
    position: fixed;
    z-index: 2;
    inset: auto 0 0;
    display: flex;
    padding-bottom: env(safe-area-inset-bottom);
    background: var(--raised);
    border-top: 1px solid var(--line);
  }
  .tab {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.125rem;
    min-height: 3.5rem;
    color: var(--muted);
    font-size: 0.75rem;
    line-height: 1.2;
    text-decoration: none;
    border: 0;
    background: none;
    cursor: pointer;
  }
  .tab[aria-current] { color: var(--ink); font-weight: 600; }
  .tab[aria-current] .icon, .tab[aria-expanded='true'] .icon { color: var(--accent); }
  .icon { position: relative; display: flex; }
  .badge { position: absolute; top: -0.375rem; left: 0.875rem; min-width: 1.125rem; padding: 0 0.25rem; font-size: 0.6875rem; line-height: 1.125rem; }
  @media (min-width: 60rem) {
    nav { inset: 0 auto 0 0; width: 11rem; flex-direction: column; padding: 1rem 0; border: 0; border-right: 1px solid var(--line); }
    .tab { flex: none; flex-direction: row; justify-content: flex-start; gap: 0.75rem; min-height: 3rem; padding-left: 1.25rem; font-size: 1rem; }
  }
</style>
