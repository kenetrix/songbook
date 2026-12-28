<script lang="ts">
  import DeviceList from '../components/DeviceList.svelte';
  import PageBar from '../components/PageBar.svelte';
  import { t } from '../lib/i18n';
  import { paths } from '../lib/state/router.svelte';
</script>

<main class="page">
  <PageBar back={paths.account} backLabel={t.account.title} heading={t.security.devices} />
  <div><DeviceList /></div>
</main>

<style>
  div { max-width: 30rem; }
</style>
