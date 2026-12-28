<script lang="ts">
  import type { InviteLink } from '../lib/api/types';
  import { t } from '../lib/i18n';
  import { paths } from '../lib/state/router.svelte';

  let { link, hint }: { link: InviteLink; hint: string } = $props();

  // The token stays behind the #, so it never shows up in server logs.
  const url = $derived(`${location.origin}/${paths.invite(link.token)}`);
  const canShare = 'share' in navigator;
  let copied = $state(false);
  let field: HTMLInputElement;

  async function copy() {
    field.select();
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      copied = false; // The link stays selected and can be copied by hand.
    }
  }

  /** The user closing the share sheet is not an error. */
  const share = () => navigator.share({ url }).catch(() => {});
</script>

<div class="link">
  <p>{hint}</p>
  <input readonly value={url} aria-label={t.users.link} bind:this={field} onfocus={() => field.select()} />
  <div class="actions">
    <button class="button" onclick={copy}>{copied ? t.users.copied : t.users.copy}</button>
    {#if canShare}<button class="button" onclick={share}>{t.users.share}</button>{/if}
  </div>
  <p class="muted">{t.users.validUntil(new Date(link.expiresAt))}</p>
</div>

<style>
  .link { display: grid; gap: 0.75rem; padding: 1rem; background: var(--raised); border: 1px solid var(--line); border-radius: var(--radius); }
  .actions { display: flex; gap: 0.5rem; }
  .muted { font-size: 0.875rem; }
</style>
