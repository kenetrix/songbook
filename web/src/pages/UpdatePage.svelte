<script lang="ts">
  import PageBar from '../components/PageBar.svelte';
  import { getLatestVersion, getUpdate, startUpdate, type UpdateStatus } from '../lib/api/admin';
  import { ApiError, messageOf } from '../lib/api/client';
  import { t } from '../lib/i18n';
  import { dialog } from '../lib/state/dialog.svelte';
  import { paths } from '../lib/state/router.svelte';

  const POLL_INTERVAL = 2000;

  let status = $state.raw<UpdateStatus>();
  /** The version this user interface came with. */
  let loadedVersion = '';
  let latest = $state.raw<{ version: string; newer: boolean }>();
  let error = $state('');
  let busy = $state(false);
  const running = $derived(status?.phase === 'running');

  async function check() {
    busy = true;
    error = '';
    try {
      status = await getUpdate();
      loadedVersion ||= status.current;
      latest = await getLatestVersion();
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }
  check();

  async function update() {
    if (!(await dialog.confirm(t.update.confirm(latest!.version)))) return;
    error = '';
    try {
      await startUpdate();
      status = { ...status!, phase: 'running' };
    } catch (e) {
      error = messageOf(e);
    }
  }

  // Follows the update. The server is gone for a moment while it restarts.
  $effect(() => {
    if (!running) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    async function poll() {
      try {
        const now = await getUpdate();
        if (stopped) return;
        // The new server comes with a new user interface.
        if (now.current !== loadedVersion && now.phase !== 'running') return location.reload();
        status = now;
      } catch (e) {
        if (!(e instanceof ApiError && e.details.code === 'offline')) error = messageOf(e);
      }
      if (!stopped) timer = setTimeout(poll, POLL_INTERVAL);
    }
    timer = setTimeout(poll, POLL_INTERVAL);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  });
</script>

<main class="page">
  <PageBar back={paths.account} backLabel={t.account.title} heading={t.update.title} />

  {#if status}
    <p>{t.update.installed(status.current)}</p>
    {#if running}
      <p role="status"><strong>{t.update.running}</strong></p>
      <p class="muted">{t.update.runningHint}</p>
    {:else}
      {#if status.phase === 'failed'}
        <p class="error" role="alert">{t.update.failed(status.version)} {t.update.reasons[status.reason || 'internal']}</p>
      {/if}
      {#if busy}
        <p class="muted" role="status">{t.update.checking}</p>
      {:else if latest?.newer}
        <p><strong>{t.update.available(latest.version)}</strong></p>
        {#if status.supported}
          <p><button class="button primary" onclick={update}>{t.update.install}</button></p>
        {:else}
          <p class="muted">{t.update.unsupported}</p>
        {/if}
      {:else if latest}
        <p class="muted" role="status">{t.update.upToDate(latest.version)}</p>
      {/if}
    {/if}
  {/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if !running && !busy && !latest?.newer}<p><button class="button" onclick={check}>{t.update.check}</button></p>{/if}
</main>

<style>
  p + p { margin-top: 0.875rem; }
</style>
