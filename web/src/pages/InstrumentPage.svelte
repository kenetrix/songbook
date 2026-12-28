<script lang="ts">
  import MetronomePanel from '../components/MetronomePanel.svelte';
  import TunerPanel from '../components/TunerPanel.svelte';
  import { t } from '../lib/i18n';
  import type { InstrumentName } from '../lib/state/router.svelte';

  let { instrument }: { instrument: InstrumentName } = $props();
</script>

<main class="page">
  <h1>{t.instrumentMenu.names[instrument]}</h1>
  <!-- Leaving a panel ends it, so that nothing listens or clicks unseen. -->
  {#if instrument === 'metronome'}
    <MetronomePanel />
  {:else}
    {#key instrument}<TunerPanel {instrument} />{/key}
  {/if}
</main>

<style>
  /* Fills the height if the app gives it one. */
  main { flex: 1; display: flex; flex-direction: column; width: 100%; min-height: 0; max-width: 32rem; }
  h1 { margin-bottom: 1rem; }
</style>
