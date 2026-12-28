<script lang="ts">
  import PageBar from '../components/PageBar.svelte';
  import { changeName } from '../lib/api/account';
  import { messageOf } from '../lib/api/client';
  import { t } from '../lib/i18n';
  import { paths, router } from '../lib/state/router.svelte';
  import { session } from '../lib/state/session.svelte';

  let name = $state(session.user!.name);
  let error = $state('');
  let busy = $state(false);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = '';
    try {
      session.start(await changeName(name));
      router.back(paths.account);
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }
</script>

<main class="page">
  <PageBar back={paths.account} backLabel={t.account.title} heading={t.account.name} />
  <form novalidate onsubmit={submit}>
    <label>{t.account.name} <input name="username" autocomplete="username" autocapitalize="off" maxlength="50" bind:value={name} /></label>
    <p class="muted">{t.account.nameHint}</p>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button class="button primary" disabled={busy || !name.trim() || name.trim() === session.user?.name}>{t.account.saveName}</button>
  </form>
</main>

<style>
  form { display: grid; gap: 0.75rem; max-width: 30rem; }
  .muted { margin-top: -0.5rem; font-size: 0.875rem; }
  button { justify-self: start; }
</style>
