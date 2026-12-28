<script lang="ts">
  import {
    disableSecondFactor, enableSecondFactor, proposeSecondFactor, type SecondFactorProposal,
  } from '../lib/api/account';
  import { messageOf } from '../lib/api/client';
  import { t } from '../lib/i18n';
  import { session } from '../lib/state/session.svelte';
  import CodeInput from './CodeInput.svelte';
  import QrCode from './QrCode.svelte';

  const active = $derived(session.user?.secondFactor ?? false);
  /** Set while the second factor is being turned on. */
  let proposal = $state.raw<SecondFactorProposal>();
  /** Whether the form to turn it off is open. */
  let disabling = $state(false);
  let password = $state('');
  let code = $state('');
  let error = $state('');
  let busy = $state(false);

  function close() {
    proposal = undefined;
    disabling = false;
    password = code = error = '';
  }

  async function attempt(action: () => Promise<void>) {
    busy = true;
    error = '';
    try {
      await action();
    } catch (e) {
      error = messageOf(e);
    } finally {
      busy = false;
    }
  }

  const begin = () =>
    attempt(async () => {
      proposal = await proposeSecondFactor();
    });

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    attempt(async () => {
      if (proposal) await enableSecondFactor(proposal.secret, password, code);
      else await disableSecondFactor(password, code);
      session.start({ ...session.user!, secondFactor: proposal !== undefined });
      close();
    });
  };
</script>

<div class="factor">
  <p class={{ on: active }}>{active ? t.security.factorOn : t.security.factorOff}</p>
  {#if !proposal && !disabling}
    <p class="muted">{active ? t.security.factorOnHint : t.security.factorOffHint}</p>
    {#if active}
      <button class="button" onclick={() => (disabling = true)}>{t.security.turnOff}</button>
    {:else}
      <button class="button primary" disabled={busy} onclick={begin}>{t.security.setUp}</button>
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
  {:else}
    <form novalidate onsubmit={submit}>
      {#if proposal}
        <p>{t.security.scan}</p>
        <QrCode value={proposal.uri} label={t.security.qrCode} />
        <a class="button" href={proposal.uri}>{t.security.openApp}</a>
        <p class="muted">{t.security.typeSecret}</p>
        <code>{proposal.secret.match(/.{1,4}/g)?.join(' ')}</code>
      {/if}
      <input type="text" name="username" value={session.user?.name} autocomplete="username" hidden />
      <label>{t.login.password} <input type="password" autocomplete="current-password" bind:value={password} /></label>
      <CodeInput bind:value={code} />
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <div class="actions">
        <button type="button" class="button" onclick={close}>{t.cancel}</button>
        <button class="button primary" disabled={busy || !password || !code}>
          {proposal ? t.security.turnOn : t.security.turnOff}
        </button>
      </div>
    </form>
  {/if}
</div>

<style>
  .factor, form { display: grid; gap: 0.75rem; justify-items: start; }
  form { width: 100%; }
  form :global(label) { width: 100%; }
  .on { color: var(--good); font-weight: 600; }
  .muted { font-size: 0.875rem; }
  code { font-family: var(--mono); overflow-wrap: anywhere; user-select: all; }
  .actions { display: flex; gap: 0.75rem; }
</style>
