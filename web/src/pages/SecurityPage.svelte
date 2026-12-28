<script lang="ts">
  import DeviceList from '../components/DeviceList.svelte';
  import PasswordForm from '../components/PasswordForm.svelte';
  import SecondFactorForm from '../components/SecondFactorForm.svelte';
  import { t } from '../lib/i18n';
  import { paths } from '../lib/state/router.svelte';

  let devices: DeviceList;
</script>

<main class="page">
  <p class="back"><a class="button bare" href={paths.account}>{t.account.back}</a></p>
  <h1>{t.security.title}</h1>
  <section>
    <h2>{t.security.factorTitle}</h2>
    <SecondFactorForm />
  </section>
  <section>
    <h2>{t.security.devices}</h2>
    <DeviceList bind:this={devices} />
  </section>
  <section>
    <h2>{t.security.passwordTitle}</h2>
    <PasswordForm onchanged={() => devices.reload()} />
  </section>
</main>

<style>
  .back { margin: -0.5rem -0.5rem 0.5rem; }
  section { margin-top: 2rem; max-width: 30rem; }
  h2 { font-size: 1.125rem; margin-bottom: 0.75rem; }
</style>
