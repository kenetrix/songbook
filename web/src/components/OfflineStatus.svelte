<script lang="ts">
  import { t } from '../lib/i18n';
  import { offlineFavorites } from '../lib/state/offline.svelte';
  import Icon from './Icon.svelte';

  const status = $derived(
    offlineFavorites.status === 'saved' && !offlineFavorites.canStart ? 'cannotStart' : offlineFavorites.status,
  );
</script>

<div>
  <Icon name="download" />
  <p>
    <span role="status">{t.offline.status[status](offlineFavorites.count)}</span>
    {#if offlineFavorites.status !== 'unsupported'}<span class="muted">{t.offline.installHint}</span>{/if}
  </p>
</div>

<style>
  div { display: flex; gap: 0.875rem; padding: 0.875rem 1rem; }
  p { display: grid; gap: 0.25rem; }
  .muted { font-size: 0.875rem; }
</style>
