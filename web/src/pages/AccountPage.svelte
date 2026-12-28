<script lang="ts">
  import { messageOf } from '../lib/api/client';
  import { t } from '../lib/i18n';
  import { requests } from '../lib/state/requests.svelte';
  import { paths } from '../lib/state/router.svelte';
  import { session } from '../lib/state/session.svelte';
  import { theme, themes } from '../lib/state/theme.svelte';

  let error = $state('');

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
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <p class="muted">{t.account.loggedInAs(session.user?.name ?? '')}</p>

  <ul class="menu">
    {#if !session.isAdmin}<li><a href={paths.requests}>{t.requests.memberTitle}</a></li>{/if}
    <li>
      <a href={paths.security}>
        {t.security.title}
        {#if session.user && !session.user.secondFactor}<span class="muted hint">{t.security.recommendation}</span>{/if}
      </a>
    </li>
  </ul>

  <section aria-labelledby="theme-title">
    <h2 id="theme-title">{t.account.theme}</h2>
    <div class="choices" role="group" aria-labelledby="theme-title">
      {#each themes as option (option)}
        <button class="button" aria-pressed={theme.current === option} onclick={() => theme.set(option)}>
          {t.account.themes[option]}
        </button>
      {/each}
    </div>
    <p class="muted">{t.account.themeHint}</p>
  </section>

  {#if session.isAdmin}
    <section aria-labelledby="admin-title">
      <h2 id="admin-title">{t.account.adminSection}</h2>
      <ul class="menu">
        <li>
          <a href={paths.requests}>
            {t.requests.adminTitle}
            {#if requests.pendingCount}<span class="badge">{requests.pendingCount}</span>{/if}
          </a>
        </li>
        <li><a href={paths.users}>{t.users.title}</a></li>
      </ul>
    </section>
  {/if}

  <button class="button" onclick={logout}>{t.account.logout}</button>
</main>

<style>
  section { display: grid; gap: 0.5rem; margin: 1.5rem 0 2rem; }
  h2 { font-size: 1rem; }
  .choices { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.5rem; max-width: 26rem; }
  .choices .button { padding: 0 0.25rem; }
  .choices [aria-pressed='true'] { border-color: var(--mark); font-weight: 600; }
  section .menu { margin-top: 0; }
  .hint, section p { font-size: 0.875rem; }
</style>
