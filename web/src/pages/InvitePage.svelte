<script lang="ts">
  import { ApiError, messageOf } from '../lib/api/client';
  import { acceptInvite, inspectInvite } from '../lib/api/users';
  import { t } from '../lib/i18n';
  import { paths, router } from '../lib/state/router.svelte';
  import { session } from '../lib/state/session.svelte';

  let { token }: { token: string } = $props();

  let ready = $state(false);
  /** Set if the link resets the password of an existing account. */
  let existingName = $state('');
  let name = $state('');
  let password = $state('');
  let error = $state('');
  let busy = $state(false);

  async function load() {
    try {
      existingName = (await inspectInvite(token)).userName;
      ready = true;
    } catch (e) {
      error = messageOf(e);
    }
  }
  load();

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = '';
    try {
      session.start(await acceptInvite(token, name, password));
      router.replace(paths.songs);
    } catch (e) {
      // With a second factor the new password alone does not log in.
      if (e instanceof ApiError && e.details.code === 'unauthenticated') router.replace(paths.songs);
      else error = messageOf(e);
    } finally {
      busy = false;
    }
  }
</script>

<main class="page">
  <h1>{existingName ? t.invite.resetTitle(existingName) : t.invite.title}</h1>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if ready}
    <form novalidate onsubmit={submit}>
      {#if existingName}
        <input type="text" name="username" value={existingName} autocomplete="username" hidden />
      {:else}
        <label>{t.login.name} <input name="username" autocomplete="username" autocapitalize="off" required maxlength="50" bind:value={name} /></label>
      {/if}
      <label>
        {t.invite.password}
        <input type="password" name="password" autocomplete="new-password" required minlength="12" bind:value={password} />
      </label>
      <button class="button primary" disabled={busy}>{existingName ? t.invite.submitReset : t.invite.submit}</button>
    </form>
  {/if}
</main>

<style>
  main { max-width: 24rem; padding-top: 14vh; }
  form { display: grid; gap: 1rem; margin-top: 1.5rem; }
  .error { margin-top: 1rem; }
</style>
