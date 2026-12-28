<script lang="ts">
  import { changeName } from '../lib/api/account';
  import { messageOf } from '../lib/api/client';
  import { t } from '../lib/i18n';
  import { connection } from '../lib/state/connection.svelte';
  import { session } from '../lib/state/session.svelte';
  import Icon from './Icon.svelte';

  const user = $derived(session.user);
  let editing = $state(false);
  let name = $state('');
  let error = $state('');
  let busy = $state(false);

  function edit() {
    name = user!.name;
    error = '';
    editing = true;
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = '';
    try {
      session.start(await changeName(name));
      editing = false;
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }
</script>

<div class="profile">
  <span class="avatar" aria-hidden="true">{[...(user?.name ?? '')][0]?.toUpperCase()}</span>
  <p><strong>{user?.name}</strong><span class="muted">{user && t.users.roles[user.role]}</span></p>
  {#if !editing && !connection.offline}
    <button class="button bare" aria-label={t.account.changeName} title={t.account.changeName} onclick={edit}><Icon name="edit" /></button>
  {/if}
</div>
{#if editing}
  <form novalidate onsubmit={submit}>
    <label>{t.account.name} <input name="username" autocomplete="username" autocapitalize="off" maxlength="50" bind:value={name} /></label>
    <p class="muted">{t.account.nameHint}</p>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="actions">
      <button type="button" class="button" onclick={() => (editing = false)}>{t.cancel}</button>
      <button class="button primary" disabled={busy || !name.trim()}>{t.account.saveName}</button>
    </div>
  </form>
{/if}

<style>
  .profile { display: flex; align-items: center; gap: 0.875rem; margin: 1rem 0 1.25rem; }
  .profile p { flex: 1; display: grid; min-width: 0; line-height: 1.3; overflow-wrap: anywhere; }
  .profile strong { font-size: 1.125rem; }
  .muted { font-size: 0.875rem; }
  .avatar {
    flex: none; display: grid; place-items: center; width: 3rem; height: 3rem; border-radius: 50%;
    font-size: 1.25rem; font-weight: 700; background: var(--action); color: var(--on-action);
  }
  form { display: grid; gap: 0.75rem; margin-bottom: 1.5rem; }
  .actions { display: flex; gap: 0.75rem; }
</style>
