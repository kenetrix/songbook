<script lang="ts">
  import { ApiError, messageOf } from '../lib/api/client';
  import CodeInput from '../components/CodeInput.svelte';
  import { getSsoInfo, takeSsoError, type SsoInfo } from '../lib/api/sso';
  import { t } from '../lib/i18n';
  import { session } from '../lib/state/session.svelte';

  let name = $state('');
  let password = $state('');
  let code = $state('');
  /** Set once the password was right and the account has a second factor. */
  let needsCode = $state(false);
  let error = $state('');
  let busy = $state(false);
  let sso = $state.raw<SsoInfo>();

  const failure = takeSsoError();
  if (failure) error = messageOf(new ApiError({ code: failure }));
  // Without it the password still works, so a failure may go unnoticed.
  getSsoInfo().then((info) => (sso = info), () => {});

  function startOver() {
    needsCode = false;
    password = code = '';
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!name.trim() || !password) {
      error = t.login.incomplete;
      return;
    }
    busy = true;
    error = '';
    try {
      await session.login(name, password, needsCode ? code : '');
    } catch (e) {
      const reason = e instanceof ApiError ? e.details.code : '';
      if (reason === 'code_required') {
        needsCode = true;
        return;
      }
      error = messageOf(e);
      code = '';
      if (reason === 'wrong_credentials') startOver();
    } finally {
      busy = false;
    }
  }
</script>

<main class="page">
  <h1>{t.appName}</h1>
  <!-- novalidate: messages appear in the page instead of browser popups. -->
  <form novalidate onsubmit={submit}>
    {#if needsCode}
      <p>{t.login.codeHint}</p>
      <CodeInput bind:value={code} focus />
    {:else}
      <label>{t.login.name} <input name="username" autocomplete="username" autocapitalize="off" required bind:value={name} /></label>
      <label>
        {t.login.password}
        <input type="password" name="password" autocomplete="current-password" required bind:value={password} />
      </label>
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="button primary" disabled={busy}>{busy ? t.login.busy : t.login.submit}</button>
    {#if needsCode}
      <button type="button" class="button" onclick={() => { startOver(); error = ''; }}>{t.login.back}</button>
    {/if}
  </form>
  {#if sso?.enabled && !needsCode}
    <p class="or"><span>{t.sso.or}</span></p>
    <a class="button" href={sso.startUrl}>{t.sso.login(sso.name)}</a>
  {/if}
</main>

<style>
  main { max-width: 24rem; padding-top: 18vh; }
  form { display: grid; gap: 1rem; margin-top: 1.5rem; }
  .or { display: flex; align-items: center; gap: 0.75rem; margin: 1.25rem 0; font-size: 0.875rem; color: var(--muted); }
  .or::before, .or::after { content: ''; flex: 1; border-top: 1px solid var(--line); }
  a { width: 100%; }
</style>
