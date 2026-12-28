<script lang="ts">
  import ConfirmDialog from './components/ConfirmDialog.svelte';
  import NavBar from './components/NavBar.svelte';
  import { t } from './lib/i18n';
  import { connection } from './lib/state/connection.svelte';
  import { requests } from './lib/state/requests.svelte';
  import { router, type Route } from './lib/state/router.svelte';
  import { session } from './lib/state/session.svelte';
  import AccountPage from './pages/AccountPage.svelte';
  import DevicesPage from './pages/DevicesPage.svelte';
  import EditPage from './pages/EditPage.svelte';
  import InstrumentPage from './pages/InstrumentPage.svelte';
  import InvitePage from './pages/InvitePage.svelte';
  import ListPage from './pages/ListPage.svelte';
  import LoginPage from './pages/LoginPage.svelte';
  import RequestsPage from './pages/RequestsPage.svelte';
  import SecurityPage from './pages/SecurityPage.svelte';
  import SongPage from './pages/SongPage.svelte';
  import SsoPage from './pages/SsoPage.svelte';
  import UpdatePage from './pages/UpdatePage.svelte';
  import UserNamePage from './pages/UserNamePage.svelte';
  import UsersPage from './pages/UsersPage.svelte';

  const adminPages: Route['page'][] = ['users', 'update', 'sso', 'edit'];
  /** Members end up in the library when they open a page for admins. */
  const route = $derived<Route>(
    adminPages.includes(router.route.page) && !session.isAdmin ? { page: 'songs' } : router.route,
  );
  const showNav = $derived(['songs', 'instrument', 'account', 'security', 'userName', 'devices', 'requests', 'users', 'update', 'sso'].includes(route.page));

  /** The tuners use exactly the height of the screen. */
  const fillsScreen = $derived(route.page === 'instrument' && route.instrument !== 'metronome');

  session.restore();

  // Loads the badge count for whoever logs in. It is only a hint, so a failure
  // may go unnoticed here; the requests page reports its own errors.
  $effect(() => {
    if (session.user) requests.load().catch(() => {});
  });
</script>

{#if route.page === 'invite'}
  {#key route.token}<InvitePage token={route.token} />{/key}
{:else if session.status === 'signedOut'}
  <LoginPage />
{:else if session.status === 'unreachable'}
  <main class="page">
    <p class="error" role="alert">{session.error}</p>
    <p><button class="button" onclick={() => session.restore()}>{t.retry}</button></p>
  </main>
{:else if session.status === 'signedIn'}
  <div class={{ 'with-nav': showNav, 'full-height': fillsScreen }}>
    {#if connection.offline}<p class="offline" role="status">{t.offline.banner}</p>{/if}
    {#if route.page === 'songs'}
      <ListPage />
    {:else if route.page === 'instrument'}
      <InstrumentPage instrument={route.instrument} />
    {:else if route.page === 'account'}
      <AccountPage />
    {:else if route.page === 'security'}
      <SecurityPage />
    {:else if route.page === 'userName'}
      <UserNamePage />
    {:else if route.page === 'devices'}
      <DevicesPage />
    {:else if route.page === 'requests'}
      <RequestsPage />
    {:else if route.page === 'users'}
      <UsersPage />
    {:else if route.page === 'update'}
      <UpdatePage />
    {:else if route.page === 'sso'}
      <SsoPage />
    {:else if route.page === 'song'}
      {#key route.id}<SongPage id={route.id} />{/key}
    {:else if route.page === 'edit'}
      {#key route.id}<EditPage id={route.id} />{/key}
    {:else}
      <EditPage />
    {/if}
  </div>
  {#if showNav}<NavBar current={route.page} />{/if}
{/if}

<ConfirmDialog />

<style>
  .with-nav {
    --nav-height: calc(3.5rem + env(safe-area-inset-bottom));
    padding-bottom: var(--nav-height);
  }
  /* Below the minimum, like on a phone held sideways, the page scrolls. */
  .full-height { display: flex; flex-direction: column; height: max(100dvh, 27rem); }
  .offline {
    padding: calc(0.375rem + env(safe-area-inset-top)) 1rem 0.375rem;
    font-size: 0.875rem;
    text-align: center;
    background: var(--raised);
    border-bottom: 1px solid var(--line);
  }
  @media (min-width: 60rem) {
    .with-nav { --nav-height: 0px; padding-left: 11rem; }
  }
</style>
