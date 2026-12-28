<script lang="ts">
  import PageBar from '../components/PageBar.svelte';
  import { messageOf } from '../lib/api/client';
  import { callbackUrl, deleteSsoSettings, getSsoSettings, saveSsoSettings, type SsoSettings } from '../lib/api/sso';
  import { t } from '../lib/i18n';
  import { dialog } from '../lib/state/dialog.svelte';
  import { paths } from '../lib/state/router.svelte';

  const empty = (): SsoSettings => ({ name: 'Pocket ID', issuer: '', clientId: '', origin: location.origin, createUsers: false });

  let settings = $state<SsoSettings>();
  let active = $state(false);
  let hasSecret = $state(false);
  let secret = $state('');
  let error = $state('');
  let saved = $state(false);
  let copied = $state(false);
  let busy = $state(false);

  async function attempt(action: () => Promise<void>) {
    busy = true;
    error = '';
    saved = false;
    try {
      await action();
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }

  attempt(async () => {
    const stored = await getSsoSettings();
    active = stored !== null;
    hasSecret = stored?.hasSecret ?? false;
    const { hasSecret: _, ...known } = stored ?? { ...empty(), hasSecret: false };
    settings = known;
  });

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    attempt(async () => {
      const { hasSecret: stored, ...known } = await saveSsoSettings(settings!, secret);
      settings = known;
      hasSecret = stored;
      secret = '';
      active = saved = true;
    });
  };

  async function turnOff() {
    if (!(await dialog.confirm(t.sso.confirmTurnOff))) return;
    attempt(async () => {
      await deleteSsoSettings();
      settings = empty();
      active = hasSecret = false;
      secret = '';
    });
  }

  async function copy(field: HTMLInputElement) {
    field.select();
    try {
      await navigator.clipboard.writeText(field.value);
      copied = true;
    } catch {
      copied = false; // The address stays selected and can be copied by hand.
    }
  }
  let callback = $state<HTMLInputElement>();
</script>

<main class="page">
  <PageBar back={paths.account} backLabel={t.account.title} heading={t.sso.title} />
  <p class="muted">{t.sso.intro}</p>

  {#if settings}
    <form novalidate onsubmit={submit}>
      <label>{t.sso.origin} <input type="url" inputmode="url" autocapitalize="off" bind:value={settings.origin} oninput={() => (copied = false)} /></label>
      <div class="callback">
        <label>{t.sso.callback} <input readonly value={callbackUrl(settings.origin)} bind:this={callback} /></label>
        <button type="button" class="button" onclick={() => copy(callback!)}>{copied ? t.users.copied : t.sso.copy}</button>
      </div>
      <p class="muted">{t.sso.callbackHint}</p>
      <label>{t.sso.issuer} <input type="url" inputmode="url" autocapitalize="off" placeholder="https://id.example.com" bind:value={settings.issuer} /></label>
      <label>{t.sso.clientId} <input autocapitalize="off" autocomplete="off" spellcheck="false" bind:value={settings.clientId} /></label>
      <label>
        {t.sso.clientSecret}
        <input type="password" autocomplete="new-password" placeholder={hasSecret ? t.sso.secretStored : ''} bind:value={secret} />
      </label>
      <label>{t.sso.name} <input maxlength="40" bind:value={settings.name} /></label>
      <label class="check"><input type="checkbox" bind:checked={settings.createUsers} /> <span>{t.sso.createUsers}</span></label>
      <p class="muted">{t.sso.createUsersHint}</p>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      {#if saved}<p role="status">{t.sso.saved}</p>{/if}
      <div class="actions">
        <button class="button primary" disabled={busy}>{busy ? t.sso.checking : active ? t.sso.save : t.sso.turnOn}</button>
        {#if active}<button type="button" class="button danger" disabled={busy} onclick={turnOff}>{t.sso.turnOff}</button>{/if}
      </div>
    </form>
  {:else if error}
    <p class="error" role="alert">{error}</p>
  {/if}
</main>

<style>
  form { display: grid; gap: 1rem; margin-top: 1.25rem; max-width: 30rem; }
  .muted { max-width: 30rem; font-size: 0.875rem; }
  form .muted { margin-top: -0.5rem; }
  .callback { display: flex; align-items: end; gap: 0.5rem; }
  .callback label { flex: 1; min-width: 0; }
  .check { display: flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; }
  .check input { flex: none; width: 1.375rem; height: 1.375rem; min-height: 0; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.75rem; }
</style>
