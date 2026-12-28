<script lang="ts">
  import { messageOf } from '../lib/api/client';
  import { beginLink, unlink, type SsoInfo } from '../lib/api/sso';
  import { t } from '../lib/i18n';
  import { session } from '../lib/state/session.svelte';

  let { info }: { info: SsoInfo & { enabled: true } } = $props();

  const linked = $derived(session.user?.linked ?? false);
  /** The provider only sends users back to this address. */
  const wrongAddress = $derived(location.origin !== info.origin);
  let open = $state(false);
  let password = $state('');
  let error = $state('');
  let busy = $state(false);

  function close() {
    open = false;
    password = error = '';
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = '';
    try {
      if (linked) {
        await unlink(password);
        session.start({ ...session.user!, linked: false });
        close();
      } else {
        location.href = (await beginLink(password)).url;
      }
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }
</script>

<div class="link">
  <p class={{ on: linked }}>{linked ? t.sso.linked : t.sso.notLinked}</p>
  {#if !linked && wrongAddress}
    <p class="muted">{t.sso.wrongAddress} <a href={`${info.origin}/#/account/security`}>{info.origin}</a></p>
  {:else if !open}
    <p class="muted">{linked ? t.sso.linkedHint(info.name) : t.sso.notLinkedHint(info.name)}</p>
    <button class="button" onclick={() => (open = true)}>{linked ? t.sso.unlink : t.sso.link}</button>
  {:else}
    <form novalidate onsubmit={submit}>
      <input type="text" name="username" value={session.user?.name} autocomplete="username" hidden />
      <label>{t.sso.password} <input type="password" autocomplete="current-password" bind:value={password} /></label>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <div class="actions">
        <button type="button" class="button" onclick={close}>{t.cancel}</button>
        <button class="button primary" disabled={busy || !password}>{linked ? t.sso.unlink : t.sso.link}</button>
      </div>
    </form>
  {/if}
</div>

<style>
  .link, form { display: grid; gap: 0.75rem; justify-items: start; }
  form, label { width: 100%; }
  .on { color: var(--good); font-weight: 600; }
  .muted { font-size: 0.875rem; overflow-wrap: anywhere; }
  .actions { display: flex; gap: 0.75rem; }
</style>
