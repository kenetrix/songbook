<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import MenuList, { type MenuItem } from '../components/MenuList.svelte';
  import OfflineStatus from '../components/OfflineStatus.svelte';
  import { getVersion } from '../lib/api/account';
  import { messageOf } from '../lib/api/client';
  import { t } from '../lib/i18n';
  import { connection } from '../lib/state/connection.svelte';
  import { requests } from '../lib/state/requests.svelte';
  import { paths, router } from '../lib/state/router.svelte';
  import { session } from '../lib/state/session.svelte';
  import { theme, themes } from '../lib/state/theme.svelte';

  let error = $state('');
  let version = $state('');

  const name = $derived(session.user?.name ?? '');
  const personal = $derived<MenuItem[]>([
    ...(session.isAdmin ? [] : [{ path: paths.requests, label: t.requests.memberTitle, icon: 'inbox' as const }]),
    {
      path: paths.security, label: t.security.title, icon: 'shield',
      hint: session.user?.secondFactor ? undefined : t.security.recommendation,
    },
  ]);
  const admin = $derived<MenuItem[]>([
    { path: paths.requests, label: t.requests.adminTitle, icon: 'inbox', badge: requests.pendingCount },
    { path: paths.users, label: t.users.title, icon: 'users' },
    { path: paths.collection, label: t.collection.title, icon: 'songs' },
    { path: paths.update, label: t.update.title, icon: 'update' },
  ]);

  onMount(() => router.restoreScroll());

  // Only a note, so a failure may go unnoticed.
  $effect(() => {
    if (!connection.offline) getVersion().then((found) => (version = found.version), () => {});
  });

  async function logout() {
    try {
      await session.logout();
      location.hash = paths.songs; // Whoever logs in next starts at the library.
    } catch (e) {
      error = messageOf(e);
    }
  }
</script>

<main class="page">
  <h1>{t.account.title}</h1>
  <div class="profile">
    <span class="avatar" aria-hidden="true">{[...name][0]?.toUpperCase()}</span>
    <p><strong>{name}</strong><span class="muted">{session.user && t.users.roles[session.user.role]}</span></p>
  </div>
  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#if !connection.offline}
    <MenuList items={personal} />
    {#if session.isAdmin}
      <section aria-labelledby="admin-title">
        <h2 id="admin-title">{t.account.adminSection}</h2>
        <MenuList items={admin} />
      </section>
    {/if}
  {/if}

  <section aria-labelledby="device-title">
    <h2 id="device-title">{t.account.deviceSection}</h2>
    <div class="card">
      <div class="theme">
        <span id="theme-title">{t.account.theme}</span>
        <div class="choices" role="group" aria-labelledby="theme-title">
          {#each themes as option (option)}
            <button aria-pressed={theme.current === option} onclick={() => theme.set(option)}>{t.account.themes[option]}</button>
          {/each}
        </div>
      </div>
      <OfflineStatus />
      {#if !connection.offline}
        <button class="logout" onclick={logout}><Icon name="logout" />{t.account.logout}</button>
      {/if}
    </div>
  </section>

  {#if version}<p class="muted version">{t.account.version(version)}</p>{/if}
</main>

<style>
  .profile { display: flex; align-items: center; gap: 0.875rem; margin: 1rem 0 1.25rem; }
  .profile p { display: grid; min-width: 0; line-height: 1.3; overflow-wrap: anywhere; }
  .profile strong { font-size: 1.125rem; }
  .profile .muted { font-size: 0.875rem; }
  .avatar {
    flex: none; display: grid; place-items: center; width: 3rem; height: 3rem; border-radius: 50%;
    font-size: 1.25rem; font-weight: 700; background: var(--action); color: var(--on-action);
  }
  section { margin-top: 1.5rem; }
  h2 { margin: 0 0 0.5rem 1rem; font-size: 0.875rem; font-weight: 600; color: var(--muted); }
  .theme { display: grid; gap: 0.5rem; padding: 0.875rem 1rem; }
  .theme + :global(div) { border-block: 1px solid var(--line); }
  .choices { display: grid; grid-template-columns: repeat(3, 1fr); padding: 0.1875rem; background: var(--paper); border: 1px solid var(--line); border-radius: var(--radius); }
  .choices button { min-height: 2.5rem; padding: 0 0.25rem; border: 0; border-radius: 7px; background: none; color: var(--muted); cursor: pointer; }
  .choices [aria-pressed='true'] { background: var(--action); color: var(--on-action); font-weight: 600; }
  .logout { display: flex; align-items: center; gap: 0.875rem; width: 100%; min-height: 3.5rem; padding: 0 1rem; border: 0; background: none; color: var(--mark); cursor: pointer; }
  .logout:focus-visible { outline-offset: -3px; }
  .version { margin-top: 1.25rem; font-size: 0.875rem; text-align: center; }
</style>
