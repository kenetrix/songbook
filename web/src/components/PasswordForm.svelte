<script lang="ts">
  import { changePassword } from '../lib/api/account';
  import { messageOf } from '../lib/api/client';
  import { t } from '../lib/i18n';
  import { session } from '../lib/state/session.svelte';

  /** Called after the password has changed, which logs out all other devices. */
  let { onchanged }: { onchanged: () => void } = $props();

  let current = $state('');
  let password = $state('');
  let error = $state('');
  let done = $state(false);
  let busy = $state(false);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = '';
    done = false;
    try {
      await changePassword(current, password);
      current = password = '';
      done = true;
      onchanged();
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }
</script>

<form novalidate onsubmit={submit}>
  <!-- Tells password managers which account the password belongs to. -->
  <input type="text" name="username" value={session.user?.name} autocomplete="username" hidden />
  <label>{t.security.currentPassword} <input type="password" autocomplete="current-password" bind:value={current} /></label>
  <label>{t.security.newPassword} <input type="password" autocomplete="new-password" bind:value={password} /></label>
  <p class="muted">{t.security.passwordHint}</p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if done}<p role="status">{t.security.passwordChanged}</p>{/if}
  <button class="button" disabled={busy || !current || !password}>{t.security.changePassword}</button>
</form>

<style>
  form { display: grid; gap: 0.75rem; justify-items: start; }
  label { width: 100%; }
  p { font-size: 0.875rem; }
</style>
